import {catalog,palette} from './catalog.js';
export function createSubjectSettings({$,$$,getState,escape,api,refresh,toast,focusController}){
  const normalize=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLocaleLowerCase('es');
  let groups=[],selected=new Set(),custom=[],signature='',initialized=false,customTarget='settings';
  const entryMap=()=>new Map(groups.flatMap(g=>g.entries).map(e=>[e.key,e]));
  function build(){
    const existing=getState().subjects,used=new Set();let index=0;
    groups=catalog.map(([name,names])=>({name,entries:names.map(label=>{const s=existing.find(s=>normalize(s.name)===normalize(label));if(s)used.add(s.id);const entry={key:s?'id-'+s.id:'cat-'+normalize(label),id:s?.id,name:s?.name||label,color:s?.color||palette[index++%palette.length]};return entry;})}));
    const extra=existing.filter(s=>!used.has(s.id)).map(s=>({key:'id-'+s.id,...s}));
    groups.unshift({name:'Tus materias y personalizadas',entries:[...extra,...custom]});
    selected=new Set(existing.filter(s=>s.active).map(s=>'id-'+s.id));
  }
  function render(target){
    const input=target==='onboarding'?$('#onboarding-search'):$('#settings-subject-search'),query=normalize(input.value),prefix=target==='onboarding'?'onb':'cfg';
    const visible=groups.map(g=>({...g,entries:g.entries.filter(e=>normalize(e.name).includes(query))})).filter(g=>g.entries.length);
    $('#'+target+'-catalog').innerHTML=visible.length?visible.map(g=>`<fieldset class="catalog-group"><legend>${escape(g.name)}</legend><div class="catalog-options">${g.entries.map(e=>`<label class="catalog-option ${selected.has(e.key)?'selected':''}" style="--subject-color:${e.color}"><input type="checkbox" data-catalog-key="${escape(e.key)}" id="${prefix}-${escape(e.key)}" ${selected.has(e.key)?'checked':''}><span class="catalog-color"></span><span>${escape(e.name)}</span></label>`).join('')}</div></fieldset>`).join(''):'<p class="empty">No aparece en el catálogo. Puedes añadirla como personalizada.</p>';
    $('#'+target+'-selected-count').textContent=`${selected.size} ${selected.size===1?'asignatura seleccionada':'asignaturas seleccionadas'}`;
    $(target==='onboarding'?'#finish-onboarding':'#save-subjects').disabled=!selected.size;
  }
  function renderBoth(){render('settings');render('onboarding');}
  for(const [selector,target] of [['#onboarding-search','onboarding'],['#settings-subject-search','settings']])$(selector).oninput=()=>render(target);
  for(const target of ['settings','onboarding'])$('#'+target+'-catalog').onchange=e=>{
    const key=e.target.dataset.catalogKey;if(!key)return;if(e.target.checked)selected.add(key);else selected.delete(key);
    for(const input of $$('[data-catalog-key]')){input.checked=selected.has(input.dataset.catalogKey);input.closest('label').classList.toggle('selected',input.checked);}
    for(const area of ['settings','onboarding']){$('#'+area+'-selected-count').textContent=`${selected.size} ${selected.size===1?'asignatura seleccionada':'asignaturas seleccionadas'}`;$(area==='onboarding'?'#finish-onboarding':'#save-subjects').disabled=!selected.size;}
  };
  async function save(button,onboarding=false){
    if(!selected.size)return;
    const map=entryMap(),subjects=[...selected].map(key=>{const e=map.get(key);return e.id?{id:e.id}:{name:e.name,color:e.color};});
    const selectedIds=new Set(subjects.map(s=>s.id));
    for(const id of focusController.protectedSubjects())if(!selectedIds.has(id)){toast('Finaliza o reinicia el Pomodoro de esa asignatura antes de desactivarla.',true);return;}
    button.disabled=true;
    try{await api('/api/subject-selection','PUT',{subjects});custom=[];await refresh();if(onboarding)$('#onboarding-dialog').close();toast('Tus asignaturas están listas.');}catch(e){toast(e.message,true);}finally{button.disabled=!selected.size;}
  }
  $('#finish-onboarding').onclick=e=>save(e.currentTarget,true);$('#save-subjects').onclick=e=>save(e.currentTarget);
  for(const target of ['settings','onboarding'])$('#'+target+'-custom').onclick=()=>{customTarget=target;$('#custom-form').reset();$('#custom-dialog').showModal();};
  $('#custom-form').onsubmit=e=>{
    e.preventDefault();const data=new FormData(e.currentTarget),name=data.get('name').trim();if(!name)return;
    const existing=[...entryMap().values()].find(e=>normalize(e.name)===normalize(name));
    if(existing)selected.add(existing.key);else{const entry={key:'custom-'+crypto.randomUUID(),name,color:data.get('color')};custom.push(entry);groups[0].entries.push(entry);selected.add(entry.key);}
    $('#custom-dialog').close();$(customTarget==='onboarding'?'#onboarding-search':'#settings-subject-search').value='';renderBoth();
  };
  $('#onboarding-dialog').addEventListener('cancel',e=>e.preventDefault());
  function sync(){
    const next=JSON.stringify(getState().subjects);
    if(!initialized||next!==signature){signature=next;build();renderBoth();initialized=true;}
    if(!getState().settings.onboarded&&!$('#onboarding-dialog').open)$('#onboarding-dialog').showModal();
  }
  function openSettings(){custom=[];build();renderBoth();}
  return {sync,openSettings};
}
