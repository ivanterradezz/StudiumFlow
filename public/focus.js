import {Pomodoro,defaults} from './pomodoro.js';

export function createFocus({$,$$,getState,api,refresh,toast,icon}){
  const storageKey='estudio-pomodoro-v2';
  let engine=new Pomodoro(),initialized=false,configSignature='',flushing=false,audio;
  const phaseNames={focus:'Concentración',short:'Descanso corto',long:'Descanso largo'};
  const forms=[$('#settings-pomodoro'),$('#duration-form')];
  const formMarkup=`<p class="help-text">Cada ronda de estudio va seguida de un descanso corto. Al completar las rondas del ciclo, toca un descanso largo.</p><div class="form-row"><label>Estudio (minutos)<input name="focus" type="number" min="1" max="180" required></label><label>Descanso corto (minutos)<input name="short" type="number" min="1" max="60" required></label></div><div class="form-row"><label>Descanso largo (minutos)<input name="long" type="number" min="1" max="120" required></label><label>Rondas por ciclo<input name="cycles" type="number" min="1" max="12" required></label></div><label class="switch-label"><input name="autoBreak" type="checkbox"> Empezar descansos automáticamente</label><label class="switch-label"><input name="autoFocus" type="checkbox"> Empezar estudio automáticamente</label><label class="switch-label"><input name="sound" type="checkbox"> Sonido al cambiar de fase</label><p class="help-text">Los ajustes se guardan para próximas visitas. Reinicia el ciclo si quieres cambiarlos durante una sesión.</p><div class="dialog-actions"><button class="button primary" type="submit">Guardar Pomodoro</button></div>`;
  forms.forEach(form=>form.innerHTML=formMarkup);
  const status=document.createElement('div');status.className='pomodoro-status';status.innerHTML='<strong id="pomodoro-phase">Concentración</strong><span id="pomodoro-round"></span><div id="pomodoro-rounds" class="round-dots"></div>';
  $('.timer-ring').before(status);
  $('#timer-reset').setAttribute('aria-label','Reiniciar ciclo Pomodoro');
  const skip=document.createElement('button');skip.className='text-button';skip.id='skip-break';skip.textContent='Saltar descanso';skip.hidden=true;$('#timer-config').after(skip);
  const retry=document.createElement('button');retry.className='button secondary';retry.id='retry-sessions';retry.textContent='Reintentar guardado';retry.hidden=true;$('#timer-feedback').after(retry);
  function persist(){try{localStorage.setItem(storageKey,JSON.stringify({config:engine.config,timer:engine.snapshot()}));}catch{/* El temporizador sigue funcionando si el navegador bloquea almacenamiento. */}}
  function fillForms(){for(const form of forms)for(const [key,value]of Object.entries(engine.config)){const field=form.elements[key];if(field.type==='checkbox')field.checked=value;else field.value=value;}}
  function update(){
    const active=getState().subjects.filter(s=>s.active);
    $('#timer-display').textContent=`${String(Math.floor(engine.remaining/60)).padStart(2,'0')}:${String(engine.remaining%60).padStart(2,'0')}`;
    $('.timer-ring').style.setProperty('--progress',`${Math.max(0,Math.min(100,(1-engine.remaining/engine.seconds)*100))}%`);
    $('.focus-card').classList.toggle('on-break',engine.phase!=='focus');
    $('#pomodoro-phase').textContent=phaseNames[engine.phase];
    const round=engine.phase==='focus'?engine.completed%engine.config.cycles+1:(engine.completed-1)%engine.config.cycles+1;
    $('#pomodoro-round').textContent=`Ronda ${round} de ${engine.config.cycles} · ${engine.completed} ${engine.completed===1?'completada':'completadas'}`;
    $('#pomodoro-rounds').innerHTML=Array.from({length:engine.config.cycles},(_,i)=>`<span class="${i<(engine.completed%engine.config.cycles||(engine.phase==='long'?engine.config.cycles:0))?'filled':''}"></span>`).join('');
    $('#timer-start').innerHTML=icon(engine.running?'pause':'play')+(engine.running?'Pausar':engine.remaining<engine.seconds?'Continuar':engine.phase==='focus'?'Empezar estudio':'Empezar descanso');
    $('#timer-start').disabled=!active.length&&engine.phase==='focus';
    $('#timer-caption').textContent=engine.running?(engine.phase==='focus'?'Este momento es para ti':'Levántate, respira y desconecta'):engine.remaining<engine.seconds?'En pausa':engine.phase==='focus'?'Momento de enfocarte':'Un respiro también cuenta';
    $('#focus-subject').disabled=engine.running||engine.remaining<engine.seconds||engine.phase!=='focus';
    if(engine.subjectId&&[...$('#focus-subject').options].some(o=>Number(o.value)===engine.subjectId))$('#focus-subject').value=engine.subjectId;
    $('#timer-config').textContent=`${engine.config.focus} / ${engine.config.short} / ${engine.config.long} min · Configurar`;
    $('#skip-break').hidden=engine.phase==='focus';
    retry.hidden=!engine.queue.length;retry.disabled=flushing;
    $('#timer-feedback').textContent=engine.queue.length?`${engine.queue.length} sesión(es) pendientes de guardar. Puedes reintentarlo.`:'Solo el tiempo de estudio completado cuenta en tu progreso.';
  }
  function unlockAudio(){if(!audio){try{audio=new (window.AudioContext||window.webkitAudioContext)();}catch{}}if(audio?.state==='suspended')audio.resume().catch(()=>{});}
  function sound(){if(!engine.config.sound||!audio)return;try{const osc=audio.createOscillator(),gain=audio.createGain();osc.type='sine';osc.frequency.value=680;gain.gain.setValueAtTime(.08,audio.currentTime);gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.5);osc.connect(gain);gain.connect(audio.destination);osc.start();osc.stop(audio.currentTime+.5);}catch{}}
  async function flush(){
    if(flushing||!engine.queue.length)return;flushing=true;update();let saved=false;
    try{
      while(engine.queue.length){await api('/api/sessions','POST',engine.queue[0]);engine.queue.shift();persist();saved=true;}
      toast('Pomodoro completado y guardado. ¡Buen trabajo!');
    }catch{toast('El estudio está pendiente de guardar. Pulsa Reintentar guardado.',true);}
    finally{flushing=false;update();if(saved)refresh().catch(()=>toast('La sesión se guardó, pero no se pudo actualizar el resumen.',true));}
  }
  function tick(){if(!initialized)return;const finished=engine.tick();if(finished){sound();toast(finished==='focus'?'Tiempo de descansar.':'Descanso terminado. Puedes seguir estudiando.');flush();}if(engine.running||finished)persist();update();}
  function sync(){
    const config={...defaults,...getState().settings.pomodoro},signature=JSON.stringify(config);
    if(!initialized){
      let saved;try{const value=JSON.parse(localStorage.getItem(storageKey));if(JSON.stringify(value?.config)===signature)saved=value.timer;}catch{}
      engine=new Pomodoro(config,saved);initialized=true;configSignature=signature;
      if(engine.subjectId&&!getState().subjects.some(s=>s.id===engine.subjectId)){engine.reset();}
      fillForms();tick();flush();
    }else if(signature!==configSignature){engine.config=config;engine.reset();configSignature=signature;fillForms();persist();}
    update();
  }
  $('#timer-start').onclick=()=>{unlockAudio();if(engine.running)engine.pause();else engine.start(Number($('#focus-subject').value));persist();update();};
  $('#timer-reset').onclick=()=>{engine.reset();persist();update();};
  skip.onclick=()=>{engine.skipBreak();persist();update();};retry.onclick=flush;
  $('#focus-subject').onchange=()=>{if(!engine.running&&engine.remaining===engine.seconds){engine.subjectId=Number($('#focus-subject').value);persist();}};
  $('#timer-config').onclick=()=>{fillForms();$('#duration-dialog').showModal();};
  for(const form of forms)form.onsubmit=async e=>{
    e.preventDefault();if(engine.busy){toast('Reinicia el ciclo Pomodoro antes de cambiar su configuración.',true);return;}
    const p={};for(const key of ['focus','short','long','cycles'])p[key]=Number(form.elements[key].value);for(const key of ['autoBreak','autoFocus','sound'])p[key]=form.elements[key].checked;
    const button=form.querySelector('button');button.disabled=true;
    try{await api('/api/settings','PUT',{pomodoro:p});await refresh();if($('#duration-dialog').open)$('#duration-dialog').close();toast('Tu Pomodoro está configurado.');}catch(error){toast(error.message,true);}finally{button.disabled=false;}
  };
  setInterval(tick,250);document.addEventListener('visibilitychange',tick);window.addEventListener('online',flush);
  return {sync,update,protectedSubjects:()=>new Set([...(engine.busy&&engine.subjectId?[engine.subjectId]:[]),...engine.queue.map(s=>s.subject_id)])};
}
