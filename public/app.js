import { createPlanner } from './planner.js';
import { createSubjectSettings } from './subject-settings.js';
import { createFocus } from './focus.js';
const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const icons = {
  settings:'<path d="M12 3 9 5 5 6l-1 4-1 2 2 3 1 4 4 1 2 1 3-2 4-1 1-4 1-2-2-3-1-4-4-1Z"/><circle cx="12" cy="12" r="3"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  check:'<path d="m8 12 3 3 5-6"/><rect x="3" y="3" width="18" height="18" rx="5"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18m-14 4h3m4 0h3"/>',
  book:'<path d="M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1Zm0 0v15"/>',
  timer:'<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6m-3 0v3m6 1 2-2"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  play:'<path d="m8 4 12 8-12 8Z"/>',
  pause:'<path d="M8 5v14M16 5v14"/>',
  reset:'<path d="M3 10a9 9 0 1 1 1 8M3 4v6h6"/>',
  chart:'<path d="M5 20v-6m7 6V5m7 15V10"/>',
  search:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  trash:'<path d="M4 6h16M9 6V3h6v3m-9 0 1 15h10l1-15M10 10v7m4-7v7"/>',
  tick:'<path d="m5 12 4 4L19 6"/>'
};
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]||icons.book}</svg>`;
$$('[data-icon]').forEach(el => el.innerHTML=icon(el.dataset.icon));
const escape = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
const parseDate = value => new Date(`${value}T12:00:00`);
const dateText = value => parseDate(value).toLocaleDateString('es-ES',{day:'numeric',month:'short'});
let state = {subjects:[],tasks:[],sessions:[],blocks:[],settings:{onboarded:false}};
const activeSubjects=()=>state.subjects.filter(s=>s.active);
const activeTasks=()=>state.tasks.filter(t=>subject(t.subject_id)?.active);
let currentView='dashboard', dashboardFilter='pending';
let toastTimeout;
function toast(message,error=false){clearTimeout(toastTimeout);$('#toast').textContent=message;$('#toast').classList.toggle('error',error);$('#toast').hidden=false;toastTimeout=setTimeout(()=>$('#toast').hidden=true,5000);}
async function api(path,method='GET',data){
  const res=await fetch(path,{method,headers:data?{'Content-Type':'application/json'}:{},body:data?JSON.stringify(data):undefined});
  const result=await res.json();
  if(!res.ok) throw new Error(result.error||'No se pudo completar la operación');
  return result;
}
async function refresh(){const next=await api('/api/state');if(!next.settings||!Array.isArray(next.blocks))throw new Error('El servidor anterior sigue abierto. Detenlo con Ctrl+C y ejecuta npm start de nuevo.');state=next;render();}
const subject = id => state.subjects.find(s=>s.id===id);
const dueLabel = task => task.due===dateKey()?'Hoy':task.due<dateKey()?`Vencida · ${dateText(task.due)}`:dateText(task.due);
function taskHTML(task){const s=subject(task.subject_id);return `<div class="task-row ${task.done?'completed':''}"><button class="task-toggle ${task.done?'done':''}" data-toggle="${task.id}" aria-label="${task.done?'Marcar pendiente':'Completar'}: ${escape(task.title)}" aria-pressed="${!!task.done}">${task.done?icon('tick'):''}</button><div class="task-content"><button class="task-title" data-edit="${task.id}">${escape(task.title)}</button><div class="task-meta"><span class="subject-label" style="--subject-color:${s?.color||'#7962df'}">${escape(s?.name||'Asignatura')}</span><span>·</span><span>${dueLabel(task)}</span></div></div><span class="priority ${task.priority}">${task.priority}</span><button class="delete-task" data-delete-task="${task.id}" aria-label="Eliminar ${escape(task.title)}">${icon('trash')}</button></div>`;}
const empty = (title,description='') => `<div class="empty"><strong>${escape(title)}</strong>${escape(description)}</div>`;
function renderTaskList(target,tasks){$(target).innerHTML=tasks.length?tasks.map(taskHTML).join(''):empty('Todo despejado por aquí.','Crea una tarea o cambia los filtros para empezar.');}
function subjectHTML(s,expanded=false){const tasks=state.tasks.filter(t=>t.subject_id===s.id),done=tasks.filter(t=>t.done).length,progress=tasks.length?Math.round(done/tasks.length*100):0,pending=tasks.length-done;return `<article class="subject-mini" style="--subject-color:${s.color}"><span class="subject-book">${icon('book')}</span><h3>${escape(s.name)}</h3><p>${pending} ${pending===1?'tarea pendiente':'tareas pendientes'}</p><div class="progress-track"><div class="progress-fill" style="--width:${progress}%"></div></div><div class="subject-progress"><span>${done} de ${tasks.length} completadas</span><span>${progress}%</span></div>${expanded?`<div class="subject-actions"><button class="text-button" data-subject-tasks="${s.id}">Ver tareas</button><button class="delete-task" data-edit-subject="${s.id}" aria-label="Editar ${escape(s.name)}">${icon('settings')}</button></div>`:''}</article>`;}
function renderSubjects(){
  $('#dashboard-subjects').innerHTML=activeSubjects().length?activeSubjects().slice(0,3).map(s=>subjectHTML(s)).join(''):empty('Crea tu primera asignatura.');
  $('#all-subjects').innerHTML=activeSubjects().length?activeSubjects().map(s=>subjectHTML(s,true)).join(''):empty('Tu nuevo comienzo.','Elige tus materias en Configuración.');
  for(const el of [$('#focus-subject'),$('#task-form select[name=subject_id]'),$('#task-subject'),$('#block-form select[name=subject_id]')]){
    const previous=el.value;
    el.innerHTML=(el.id==='task-subject'?'<option value="">Asignaturas activas</option>':'')+(el.id==='task-subject'?state.subjects:activeSubjects()).map(s=>`<option value="${s.id}">${escape(s.name)}${s.active?'':' (desactivada)'}</option>`).join('');
    if([...el.options].some(o=>o.value===previous))el.value=previous;
  }
  focusController.update();
}
function render(){
  const pending=activeTasks().filter(t=>!t.done),done=activeTasks().filter(t=>t.done);
  const todayMinutes=state.sessions.filter(s=>dateKey(new Date(s.completed_at))===dateKey()).reduce((sum,s)=>sum+s.minutes,0);
  $('#stats').innerHTML=[['check',pending.length,'Tareas pendientes'],['tick',done.length,'Tareas completadas'],['timer',`${todayMinutes}<span style="font-size:12px;letter-spacing:0;font-weight:400"> min</span>`,'Concentración hoy'],['book',activeSubjects().length,'Asignaturas activas']].map(([i,n,t])=>`<div class="stat"><span class="icon-tile">${icon(i)}</span><div><strong>${n}</strong><small>${t}</small></div></div>`).join('');
  $('#nav-count').textContent=pending.length;$('#pending-count').textContent=pending.length;
  focusController.sync();renderSubjects();renderDashboardTasks();renderAllTasks();planner.render();renderWeek();renderHistory();subjectSettings.sync();
}
function renderDashboardTasks(){
  let tasks=activeTasks().filter(t=>dashboardFilter==='done'?t.done:!t.done);
  if(dashboardFilter==='today')tasks=tasks.filter(t=>t.due===dateKey());
  renderTaskList('#dashboard-tasks',tasks.slice(0,4));
}
function renderAllTasks(){
  const query=$('#task-search').value.toLocaleLowerCase('es'),status=$('#task-status').value,subjectId=$('#task-subject').value;
  renderTaskList('#all-tasks',state.tasks.filter(t=>(status==='all'||(status==='done'?t.done:!t.done))&&(subjectId?t.subject_id===Number(subjectId):subject(t.subject_id)?.active)&&(t.title+' '+t.notes).toLocaleLowerCase('es').includes(query)));
}
function renderWeek(){
  const monday=new Date();monday.setHours(0,0,0,0);monday.setDate(monday.getDate()-(monday.getDay()+6)%7);
  const days=Array.from({length:7},(_,i)=>{const d=new Date(monday);d.setDate(d.getDate()+i);return {date:d,key:dateKey(d)};});
  const totals=days.map(d=>state.sessions.filter(s=>dateKey(new Date(s.completed_at))===d.key).reduce((a,s)=>a+s.minutes,0));
  const max=Math.max(60,...totals);$('#week-total').textContent=totals.reduce((a,b)=>a+b,0);
  $('#week-chart').innerHTML=days.map((d,i)=>`<div class="chart-day ${d.key===dateKey()?'today':''}" aria-label="${d.date.toLocaleDateString('es-ES',{weekday:'long'})}: ${totals[i]} minutos"><div class="chart-bar" style="--height:${Math.max(4,totals[i]/max*65)}px" title="${totals[i]} min"></div><span>${['L','M','X','J','V','S','D'][i]}</span></div>`).join('');
}
function renderHistory(){
  $('#session-history').innerHTML=state.sessions.length?state.sessions.slice(0,30).map(s=>`<div class="session-row"><div>${escape(subject(s.subject_id)?.name)}<small>${new Date(s.completed_at).toLocaleString('es-ES',{dateStyle:'medium',timeStyle:'short'})}</small></div><strong>${s.minutes} min</strong></div>`).join(''):empty('Tu próxima sesión te espera.','Elige una asignatura y dedica unos minutos a avanzar.');
}
const headings={dashboard:['Mi resumen','Todo empieza con un buen plan.','Despeja tu mente. Organiza tu día y deja espacio para aprender.'],tasks:['Mis tareas','Menos ruido. Más claridad.','Cada tarea tiene su momento. Encuentra el siguiente paso.'],calendar:['Calendario','Hazle espacio a tus planes.','Reserva tiempo para aprender, una asignatura a la vez.'],subjects:['Asignaturas','Cada materia, en su sitio.','Construye tu espacio de estudio, asignatura a asignatura.'],focus:['Concentración','Aquí y ahora.','Alterna estudio y descanso con un Pomodoro a tu medida.'],settings:['Configuración','Un espacio que se adapta a ti.','Tus asignaturas y tu ritmo de estudio, como tú prefieras.']};
const timerCard=$('.focus-card');const dashboardGrid=$('.dashboard-grid');
function showView(view){
  if(!headings[view])return;
  currentView=view;$$('.view').forEach(el=>el.hidden=el.id!==`${view}-view`);$$('.nav-item').forEach(el=>el.classList.toggle('active',el.dataset.view===view));
  const [name,title,description]=headings[view];$('#breadcrumb').textContent=name;$('#page-title').textContent=title;$('#page-description').textContent=description;
  if(view==='focus')$('#focus-slot').append(timerCard);else dashboardGrid.insertBefore(timerCard,$('.subjects-card'));
  if(view==='settings')subjectSettings.openSettings();
  if(view==='calendar')planner.onShow();
  window.scrollTo({top:0,behavior:'instant'});
}
function openTask(id){
  if(!activeSubjects().length){toast('Primero elige una asignatura en Configuración.');showView('settings');return;}
  const form=$('#task-form');form.reset();const task=state.tasks.find(t=>t.id===id);
  $('#task-dialog-title').textContent=task?'Editar tarea':'Nueva tarea';
  form.elements.id.value=task?.id||'';form.elements.title.value=task?.title||'';form.elements.due.value=task?.due||(currentView==='calendar'?planner.selectedDay():dateKey());
  form.elements.priority.value=task?.priority||'Media';form.elements.notes.value=task?.notes||'';
  if(task){if(!subject(task.subject_id)?.active){const option=new Option(subject(task.subject_id).name+' (desactivada)',task.subject_id);form.elements.subject_id.add(option);}form.elements.subject_id.value=task.subject_id;}
  $('#task-dialog').showModal();form.elements.title.focus();
}
let confirmedAction;
function confirmDelete(message,action){$('#confirm-message').textContent=message;confirmedAction=action;$('#confirm-dialog').showModal();}
$('#confirm-cancel').onclick=()=>$('#confirm-dialog').close();
$('#confirm-delete').onclick=async()=>{const button=$('#confirm-delete');button.disabled=true;try{await confirmedAction();$('#confirm-dialog').close();await refresh();toast('Eliminado.');}catch(e){toast(e.message,true);}finally{button.disabled=false;}};
document.addEventListener('click',async e=>{
  const button=e.target.closest('button');if(!button)return;
  const d=button.dataset;
  try{
    if(d.view)showView(d.view);
    if(d.filter){dashboardFilter=d.filter;$$('.tabs button').forEach(el=>el.classList.toggle('active',el===button));renderDashboardTasks();}
    if(d.close)$('#'+d.close).close();
    if(d.edit)openTask(Number(d.edit));
    if(d.toggle){const task=state.tasks.find(t=>t.id===Number(d.toggle));button.disabled=true;await api(`/api/tasks/${task.id}`,'PATCH',{done:!task.done});await refresh();}
    if(d.deleteTask){const task=state.tasks.find(t=>t.id===Number(d.deleteTask));confirmDelete(`¿Eliminar «${task.title}»?`,()=>api(`/api/tasks/${task.id}`,'DELETE'));}
    if(d.editSubject)openSubject(Number(d.editSubject));
    if(d.subjectTasks){showView('tasks');$('#task-subject').value=d.subjectTasks;$('#task-status').value='all';renderAllTasks();}
  }catch(error){button.disabled=false;toast(error.message,true);}
});
$('#new-task').onclick=()=>openTask();
function openSubject(id){const form=$('#subject-form');form.reset();const s=subject(id);form.elements.id.value=s?.id||'';form.elements.name.value=s?.name||'';form.elements.color.value=s?.color||'#7962df';$('#subject-dialog-title').textContent=s?'Editar asignatura':'Nueva asignatura';$('#subject-dialog').showModal();}
$('#new-subject').onclick=()=>openSubject();
$('#task-search').oninput=renderAllTasks;$('#task-status').onchange=renderAllTasks;$('#task-subject').onchange=renderAllTasks;
async function submitForm(form,action){const button=form.querySelector('button[type=submit]')||form.querySelector('.primary');button.disabled=true;try{await action(new FormData(form));form.closest('dialog').close();await refresh();toast('Guardado. Ya tienes un paso más claro.');}catch(e){toast(e.message,true);}finally{button.disabled=false;}}
$('#task-form').onsubmit=e=>{e.preventDefault();submitForm(e.currentTarget,data=>{const task={title:data.get('title'),subject_id:Number(data.get('subject_id')),due:data.get('due'),priority:data.get('priority'),notes:data.get('notes')};return api('/api/tasks'+(data.get('id')?'/'+data.get('id'):''),data.get('id')?'PUT':'POST',task);});};
$('#subject-form').onsubmit=e=>{e.preventDefault();submitForm(e.currentTarget,data=>api('/api/subjects'+(data.get('id')?'/'+data.get('id'):''),data.get('id')?'PUT':'POST',{name:data.get('name'),color:data.get('color')}));};
$('#export-data').onclick=async()=>{try{const data=await api('/api/state');const url=URL.createObjectURL(new Blob([JSON.stringify({exported_at:new Date().toISOString(),...data},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`estudio-${dateKey()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Datos exportados.');}catch(e){toast(e.message,true);}};
$('#top-date').textContent=new Date().toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long'});
const context={getState:()=>state,$,$$,escape,icon,dateKey,parseDate,subject,api,refresh,toast,empty,renderTaskList,showView,confirmDelete};
const focusController=createFocus(context);
const planner=createPlanner(context);
const subjectSettings=createSubjectSettings({...context,focusController});
refresh().catch(e=>{toast(e.message==='Failed to fetch'?'No se ha podido conectar con el servidor. Recarga para reintentar.':e.message,true);$('#dashboard-tasks').innerHTML=empty('No se pudieron cargar tus datos.','Si acabas de actualizar, reinicia el servidor con Ctrl+C y npm start. Después recarga la página.');});




