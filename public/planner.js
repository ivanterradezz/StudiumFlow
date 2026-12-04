export function createPlanner({$,$$,getState,escape,dateKey,parseDate,subject,api,refresh,toast,empty,renderTaskList,showView,confirmDelete}){
  let selected=dateKey(),mode=window.matchMedia('(max-width:730px)').matches?'day':'week',dragging=null,needsScroll=true,suppressClick=false;
  const minutes=value=>Number(value.slice(0,2))*60+Number(value.slice(3));
  const time=value=>`${String(Math.floor(value/60)).padStart(2,'0')}:${String(value%60).padStart(2,'0')}`;
  const addDays=(key,amount)=>{const d=parseDate(key);d.setDate(d.getDate()+amount);return dateKey(d);};
  const monday=key=>{const d=parseDate(key);return addDays(key,-(d.getDay()+6)%7);};
  function days(){return mode==='day'?[selected]:Array.from({length:7},(_,i)=>addDays(monday(selected),i));}
  function visibleBlocks(){return getState().blocks;}
  function render(){
    const state=getState();$('#calendar-date').value=selected;
    const d=parseDate(selected),range=days();
    $('#calendar-title').textContent=mode==='week'?`${parseDate(range[0]).toLocaleDateString('es-ES',{day:'numeric',month:'short'})} – ${parseDate(range[6]).toLocaleDateString('es-ES',{day:'numeric',month:'short',year:'numeric'})}`:d.toLocaleDateString('es-ES',mode==='month'?{month:'long',year:'numeric'}:{weekday:'long',day:'numeric',month:'long'});
    $$('[data-calendar-mode]').forEach(button=>button.classList.toggle('active',button.dataset.calendarMode===mode));
    $('#calendar-grid').hidden=mode!=='month';$('#time-calendar').hidden=mode==='month';
    if(mode==='month')renderMonth(d);else renderTime(range);
    $('#selected-date').textContent=d.toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long'});
    const blocks=visibleBlocks().filter(b=>b.day===selected);
    $('#day-blocks').innerHTML=blocks.length?`<div class="day-block-list">${blocks.map(b=>`<button class="day-block" data-block="${b.id}" style="--subject-color:${subject(b.subject_id)?.color||'#7962df'}"><strong>${b.start} – ${b.end}</strong><span>${escape(subject(b.subject_id)?.name)}${b.title?' · '+escape(b.title):''}${subject(b.subject_id)?.active?'':' (desactivada)'}</span></button>`).join('')}</div>`:'<p class="help-text day-empty">Sin bloques de estudio para este día.</p>';
    renderTaskList('#calendar-tasks',state.tasks.filter(t=>t.due===selected));
  }
  function renderMonth(d){
    const first=monday(dateKey(new Date(d.getFullYear(),d.getMonth(),1)));
    $('#calendar-grid').innerHTML=['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(name=>`<div class="calendar-day-name">${name}</div>`).join('')+Array.from({length:42},(_,i)=>{
      const key=addDays(first,i),date=parseDate(key),blocks=visibleBlocks().filter(b=>b.day===key),tasks=getState().tasks.filter(t=>t.due===key&&!t.done),labels=[...blocks.map(b=>`${b.start} ${subject(b.subject_id)?.name}`),...tasks.map(t=>t.title)];
      return `<button class="calendar-cell ${date.getMonth()!==d.getMonth()?'outside':''} ${key===dateKey()?'today':''} ${key===selected?'selected':''}" data-planner-day="${key}" aria-label="${date.toLocaleDateString('es-ES')}: ${blocks.length} bloques y ${tasks.length} tareas"><span>${date.getDate()}</span>${labels.slice(0,2).map(label=>`<span class="calendar-task">${escape(label)}</span>`).join('')}${labels.length>2?`<small>+${labels.length-2}</small>`:''}</button>`;
    }).join('');
  }
  function renderTime(range){
    const old=$('.time-scroll'),scroll=old?.scrollTop??7*56;
    $('#time-calendar').innerHTML=`<div class="time-scroll"><div class="time-sheet ${mode==='day'?'single-day':''}" style="--days:${range.length}"><div class="time-head"><div class="time-zone">Hora<br>local</div>${range.map(key=>{const d=parseDate(key);return `<div class="time-day-head ${key===dateKey()?'today':''}"><button data-planner-day="${key}"><span>${d.toLocaleDateString('es-ES',{weekday:'short'})}</span><strong>${d.getDate()}</strong></button><div class="all-day-tasks">${getState().tasks.filter(t=>t.due===key&&!t.done).slice(0,2).map(t=>`<button data-edit="${t.id}" title="${escape(t.title)}">${escape(t.title)}</button>`).join('')}</div></div>`;}).join('')}</div><div class="time-body"><div class="time-labels">${Array.from({length:24},(_,h)=>`<span style="top:${h*56}px">${String(h).padStart(2,'0')}:00</span>`).join('')}</div>${range.map(key=>`<div class="time-column" data-column-day="${key}">${Array.from({length:48},(_,slot)=>`<button class="time-slot" style="top:${slot*28}px" data-slot="${key}@${slot*30}" aria-label="Programar estudio el ${parseDate(key).toLocaleDateString('es-ES')} a las ${time(slot*30)}"></button>`).join('')}${visibleBlocks().filter(b=>b.day===key).map(b=>{const s=subject(b.subject_id);return `<button class="study-block ${s?.active?'':'archived-block'}" draggable="false" data-block="${b.id}" style="top:${minutes(b.start)/60*56}px;height:${Math.max(20,(minutes(b.end)-minutes(b.start))/60*56)}px;--subject-color:${s?.color||'#7962df'}" aria-label="${escape(s?.name)} de ${b.start} a ${b.end}${b.title?': '+escape(b.title):''}"><strong>${escape(s?.name)}${s?.active?'':' (desactivada)'}</strong><span>${b.start} – ${b.end}</span>${b.title?`<small>${escape(b.title)}</small>`:''}</button>`;}).join('')}</div>`).join('')}</div></div></div>`;
    $('.time-scroll').scrollTop=needsScroll?7*56:scroll;if(!$('#calendar-view').hidden)needsScroll=false;
  }
  function openBlock(id,day=selected,start='17:00'){
    const active=getState().subjects.filter(s=>s.active),block=visibleBlocks().find(b=>b.id===id);
    if(!active.length&&!block){toast('Elige al menos una asignatura en Configuración.');showView('settings');return;}
    const form=$('#block-form');form.reset();form.elements.id.value=block?.id||'';
    const choices=[...active];if(block&&!choices.some(s=>s.id===block.subject_id))choices.push(subject(block.subject_id));
    form.elements.subject_id.innerHTML=choices.map(s=>`<option value="${s.id}">${escape(s.name)}${s.active?'':' (desactivada)'}</option>`).join('');
    if(block)form.elements.subject_id.value=block.subject_id;
    form.elements.title.value=block?.title||'';form.elements.day.value=block?.day||day;form.elements.start.value=block?.start||start;form.elements.end.value=block?.end||time(Math.min(1439,minutes(start)+60));form.elements.notes.value=block?.notes||'';
    $('#block-dialog-title').textContent=block?'Editar bloque de estudio':'Planificar estudio';$('#block-repeat-label').hidden=!!block;$('#delete-block').hidden=!block;
    $('#block-help').textContent=block?'Los cambios afectan solo a este bloque.':'Puedes repetirlo semanalmente. Cada bloque se podrá editar por separado.';
    $('#block-dialog').showModal();
  }
  document.addEventListener('click',e=>{
    const button=e.target.closest('button');if(!button)return;
    if(button.dataset.calendarMode){mode=button.dataset.calendarMode;needsScroll=true;render();}
    if(button.dataset.plannerDay){selected=button.dataset.plannerDay;mode='day';needsScroll=true;render();}
    if(button.dataset.slot){const [day,min]=button.dataset.slot.split('@');selected=day;openBlock(null,day,time(Number(min)));}
    if(button.dataset.block)openBlock(Number(button.dataset.block));
  });
  $('#new-block').onclick=()=>openBlock();
  $('#calendar-date').onchange=e=>{if(!e.target.value)return;selected=e.target.value;needsScroll=true;render();};
  for(const [id,direction]of [['prev-month',-1],['next-month',1]])$('#'+id).onclick=()=>{if(mode==='month'){const d=parseDate(selected);d.setDate(1);d.setMonth(d.getMonth()+direction);selected=dateKey(d);}else selected=addDays(selected,direction*(mode==='week'?7:1));render();};
  $('#calendar-today').onclick=()=>{selected=dateKey();render();};
  $('#block-form').onsubmit=async e=>{
    e.preventDefault();const form=e.currentTarget,data=new FormData(form),id=data.get('id');
    if(data.get('end')<=data.get('start')){toast('La hora de fin debe ser posterior al inicio.',true);return;}
    const button=form.querySelector('button[type=submit]');button.disabled=true;
    try{await api('/api/blocks'+(id?'/'+id:''),id?'PUT':'POST',{subject_id:Number(data.get('subject_id')),title:data.get('title'),day:data.get('day'),start:data.get('start'),end:data.get('end'),notes:data.get('notes'),repeat_weeks:Number(data.get('repeat_weeks'))});selected=data.get('day');await refresh();$('#block-dialog').close();toast(id?'Bloque actualizado.':'Tiempo de estudio reservado.');}catch(error){toast(error.message,true);}finally{button.disabled=false;}
  };
  $('#delete-block').onclick=()=>{
    const id=Number($('#block-form').elements.id.value);
    confirmDelete('¿Eliminar este bloque del calendario? Las tareas y las sesiones completadas se conservarán.',async()=>{await api('/api/blocks/'+id,'DELETE');$('#block-dialog').close();});
  };
  $('#time-calendar').addEventListener('dragstart',e=>e.preventDefault());
  $('#time-calendar').addEventListener('click',e=>{if(suppressClick){suppressClick=false;e.preventDefault();e.stopPropagation();}},true);
  $('#time-calendar').addEventListener('pointerdown',e=>{
    const element=e.target.closest('.study-block');if(!element||e.button!==0)return;
    dragging={id:Number(element.dataset.block),element,x:e.clientX,y:e.clientY,pointerId:e.pointerId,moved:false};
    element.setPointerCapture(e.pointerId);
  });
  $('#time-calendar').addEventListener('pointermove',e=>{
    if(!dragging||e.pointerId!==dragging.pointerId)return;
    const dx=e.clientX-dragging.x,dy=e.clientY-dragging.y;
    if(!dragging.moved&&Math.hypot(dx,dy)<6)return;
    dragging.moved=true;dragging.element.classList.add('dragging');dragging.element.style.transform=`translate(${dx}px,${dy}px)`;dragging.element.style.zIndex='5';
  });
  $('#time-calendar').addEventListener('pointercancel',()=>{if(dragging){dragging.element.style.transform='';dragging.element.classList.remove('dragging');dragging=null;}});
  $('#time-calendar').addEventListener('pointerup',async e=>{
    if(!dragging||e.pointerId!==dragging.pointerId)return;
    const move=dragging;dragging=null;move.element.style.transform='';move.element.classList.remove('dragging');
    if(!move.moved)return;
    suppressClick=true;e.preventDefault();
    const column=$$('.time-column').find(column=>{const box=column.getBoundingClientRect();return e.clientX>=box.left&&e.clientX<box.right&&e.clientY>=box.top&&e.clientY<box.bottom;});
    if(!column){render();return;}
    const block=visibleBlocks().find(b=>b.id===move.id),day=column.dataset.columnDay;
    const min=Math.round((minutes(block.start)+(e.clientY-move.y)/56*60)/30)*30,length=minutes(block.end)-minutes(block.start);
    if(min<0||min+length>1439){toast('El bloque debe terminar dentro del mismo día.',true);render();return;}
    if(day===block.day&&min===minutes(block.start)){render();return;}
    try{await api('/api/blocks/'+block.id,'PUT',{...block,day,start:time(min),end:time(min+length)});selected=day;await refresh();toast('Bloque movido.');}catch(error){toast(error.message,true);render();}
  });
  return {render,selectedDay:()=>selected,onShow:()=>{if($('.time-scroll')&&needsScroll){$('.time-scroll').scrollTop=7*56;needsScroll=false;}}};
}

