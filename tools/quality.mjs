import {existsSync,readFileSync} from 'node:fs';
import {assess} from './quality-policy.mjs';
const path = 'loopcade.quality.json';
if (!existsSync(path) && process.argv.includes('--optional')) {
  console.warn('TR/EN review pending. Copy quality.example.json to '+path+' and run npm run quality.');
} else {
  try {
    const report = assess(JSON.parse(readFileSync(path,'utf8')));
    console.log(JSON.stringify(report,null,2));
    if (!report.readyForReview) process.exitCode = 1;
  } catch (e) { console.error(path+': '+e.message); process.exitCode = 1; }
}
