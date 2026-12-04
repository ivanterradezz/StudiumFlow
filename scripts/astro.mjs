import {spawn} from 'node:child_process';
const command=process.argv[2]||'build';
const environment={...process.env,ASTRO_TELEMETRY_DISABLED:'1'};
let backend;
if(command==='dev')backend=spawn(process.execPath,['--watch','server.js'],{stdio:'inherit',env:{...environment,PORT:'3219'}});
const frontend=spawn(process.execPath,['node_modules/astro/bin/astro.mjs',command],{stdio:'inherit',env:environment});
function stop(){frontend.kill();backend?.kill();}
process.on('SIGINT',stop);process.on('SIGTERM',stop);
frontend.on('error',error=>{console.error(error);stop();process.exitCode=1;});
frontend.on('exit',code=>{backend?.kill();process.exitCode=code??1;});
