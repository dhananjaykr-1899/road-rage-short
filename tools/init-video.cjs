// node tools/init-video.cjs <video-name-or-path> [--force]   (name is looked up in the videos folder from tools/config.json)
const P = require('./plan.cjs'), a = process.argv.slice(2), v = P.resolveVideo(a.find(x => !x.startsWith('--')));
const r = P.ensureVideo(v, a.includes('--force'));
console.log(r.created ? 'wrote ' + r.out : 'project.json exists (your edits are kept). Use --force to rebuild it.');
console.log(`${r.shots} shots, ${r.seconds}s -> ${r.jobs} reference images go into ${v}\\references`);
