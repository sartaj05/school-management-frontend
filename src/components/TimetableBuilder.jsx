import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { confirmPopup } from '../lib/confirmPopup'

const days = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
const empty = {class_id:'',subject_id:'',teacher_id:'',room:'',periods:1}
export default function TimetableBuilder({onPublished}) {
  const [options,setOptions] = useState({classes:[],subjects:[],teachers:[]})
  const [requirements,setRequirements] = useState([{...empty}])
  const [slots,setSlots] = useState([0,1,2,3,4].flatMap(weekday=>[8,9,10,11].map(hour=>({weekday,start_time:`${String(hour).padStart(2,'0')}:00`,end_time:`${String(hour+1).padStart(2,'0')}:00`}))))
  const [slot,setSlot] = useState({weekday:0,start_time:'08:00',end_time:'09:00'})
  const [teachers,setTeachers] = useState({}), [preview,setPreview] = useState(null)
  const [busy,setBusy] = useState(false), [error,setError] = useState(''), [notice,setNotice] = useState('')
  useEffect(()=>{let live=true;api('/timetable-builder/options').then(r=>{if(live)setOptions(r)}).catch(e=>{if(live)setError(e.message)});return()=>{live=false}},[])
  const change = (i,key,value)=>{setPreview(null);setRequirements(rows=>rows.map((r,j)=>i===j?{...r,[key]:value}:r))}
  const rule = id=>teachers[id] || {max_daily:8,max_weekly:40,start_time:'08:00',end_time:'17:00',days:[0,1,2,3,4,5,6]}
  const updateRule = (id,key,value)=>{setPreview(null);setTeachers({...teachers,[id]:{...rule(id),[key]:value}})}
  async function generate(e){e.preventDefault();setBusy(true);setError('');setNotice('');setPreview(null);try{
    const constraints=Object.fromEntries([...new Set(requirements.map(r=>r.teacher_id))].map(id=>{const r=rule(id);return [id,{max_daily:Number(r.max_daily),max_weekly:Number(r.max_weekly),availability:r.days.map(weekday=>({weekday,start_time:r.start_time,end_time:r.end_time}))}]}))
    setPreview(await api('/timetable-builder/preview',{method:'POST',body:JSON.stringify({requirements,slots,teachers:constraints})}))
  }catch(e){setError(e.message)}finally{setBusy(false)}}
  async function publish(){if(!await confirmPopup({title:'Publish timetable?',message:'Add the previewed lessons to the current timetable?',confirmLabel:'Publish'}))return;setBusy(true);setError('');try{const r=await api(`/timetable-builder/${preview.id}/publish`,{method:'POST'});setNotice(r.message);setPreview(null);await onPublished?.()}catch(e){setError(e.message)}finally{setBusy(false)}}
  return <details className="data-panel"><summary>Automatic timetable builder</summary><p>Generate additional lessons around existing periods. Review the complete preview before publishing.</p>{error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
    <form onSubmit={generate}><fieldset disabled={busy}><legend>Teaching requirements</legend>{requirements.map((r,i)=><div className="field-grid" key={i}>
      <label>Class<select required value={r.class_id} onChange={e=>change(i,'class_id',e.target.value)}><option value="">Choose class</option>{options.classes.map(c=><option key={c.id} value={c.id}>{c.class_name} {c.section}</option>)}</select></label>
      <label>Subject<select required value={r.subject_id} onChange={e=>change(i,'subject_id',e.target.value)}><option value="">Choose subject</option>{options.subjects.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label>Teacher<select required value={r.teacher_id} onChange={e=>change(i,'teacher_id',e.target.value)}><option value="">Choose teacher</option>{options.teachers.map(c=><option key={c.id} value={c.id}>{c.full_name}</option>)}</select></label>
      <label>Room<input value={r.room} maxLength={80} onChange={e=>change(i,'room',e.target.value)}/></label><label>Lessons to add<input required type="number" min={1} max={40} value={r.periods} onChange={e=>change(i,'periods',e.target.value)}/></label>
      <button type="button" disabled={requirements.length===1} onClick={()=>{setRequirements(requirements.filter((_,j)=>i!==j));setPreview(null)}}>Remove requirement</button></div>)}<button type="button" onClick={()=>{setRequirements([...requirements,{...empty}]);setPreview(null)}}>Add requirement</button></fieldset>
      <fieldset disabled={busy}><legend>Available lesson slots</legend><div className="field-grid"><label>Day<select value={slot.weekday} onChange={e=>setSlot({...slot,weekday:Number(e.target.value)})}>{days.map((d,i)=><option key={d} value={i}>{d}</option>)}</select></label><label>Slot starts<input type="time" value={slot.start_time} onChange={e=>setSlot({...slot,start_time:e.target.value})}/></label><label>Slot ends<input type="time" value={slot.end_time} onChange={e=>setSlot({...slot,end_time:e.target.value})}/></label><button type="button" onClick={()=>{setSlots([...slots,slot]);setPreview(null)}}>Add slot</button></div><ul>{slots.map((s,i)=><li key={i}>{days[s.weekday]} {s.start_time}–{s.end_time} <button type="button" onClick={()=>{setSlots(slots.filter((_,j)=>i!==j));setPreview(null)}}>Remove slot {i+1}</button></li>)}</ul></fieldset>
      <fieldset disabled={busy}><legend>Teacher availability and workload</legend>{[...new Set(requirements.map(r=>r.teacher_id).filter(Boolean))].map(id=>{const r=rule(id);return <div key={id}><b>{options.teachers.find(t=>String(t.id)===String(id))?.full_name}</b><div className="field-grid"><label>Maximum lessons per day<input type="number" required min={1} max={24} value={r.max_daily} onChange={e=>updateRule(id,'max_daily',e.target.value)}/></label><label>Maximum lessons per week<input type="number" required min={1} max={100} value={r.max_weekly} onChange={e=>updateRule(id,'max_weekly',e.target.value)}/></label><label>Available from<input type="time" required value={r.start_time} onChange={e=>updateRule(id,'start_time',e.target.value)}/></label><label>Available until<input type="time" required value={r.end_time} onChange={e=>updateRule(id,'end_time',e.target.value)}/></label></div>{days.map((day,i)=><label key={day}><input type="checkbox" checked={r.days.includes(i)} onChange={e=>updateRule(id,'days',e.target.checked?[...r.days,i]:r.days.filter(d=>d!==i))}/>{day}</label>)}</div>})}</fieldset>
      <button disabled={busy || !slots.length || requirements.some(r=>r.teacher_id&&!rule(r.teacher_id).days.length)}>Generate preview</button></form>
    {preview&&<section><h3>Preview: {preview.periods.length} lessons</h3><table><thead><tr><th>Day</th><th>Time</th><th>Class</th><th>Subject</th><th>Teacher</th><th>Room</th></tr></thead><tbody>{preview.periods.map((p,i)=><tr key={i}><td>{days[p.weekday]}</td><td>{p.start_time}–{p.end_time}</td><td>{options.classes.find(c=>c.id===p.class_id)?.class_name}</td><td>{options.subjects.find(c=>c.id===p.subject_id)?.name}</td><td>{options.teachers.find(c=>c.id===p.teacher_id)?.full_name}</td><td>{p.room}</td></tr>)}</tbody></table><button disabled={busy} onClick={publish}>Publish preview</button></section>}
  </details>
}
