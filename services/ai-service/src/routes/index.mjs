import {account} from './account.mjs';
import {wellness} from './wellness.mjs';
import {learning} from './learning.mjs';
import {library} from './library.mjs';
import {hub} from './hub.mjs';
import {progress} from './progress.mjs';
import {assistant} from './assistant.mjs';
import {analysisImport} from './analysis-import.mjs';
import {community} from './community.mjs';
import {discovery} from './discovery.mjs';
import {registration} from './registration.mjs';
import {conversations} from './conversations.mjs';
import {history} from './history.mjs';
import {vision} from './vision.mjs';
const routes=[
 [path=>path.startsWith('/api/v1/account/')&&['password','export','recovery-code','operations','usage'].includes(path.split('/').at(-1)),account],
 [path=>path.startsWith('/api/v1/wellness/'),wellness],
 [path=>path.startsWith('/api/v1/learning/'),learning],
 [path=>path.startsWith('/api/v1/library/'),library],
 [path=>path.startsWith('/api/v1/hub/'),hub],
 [path=>path.startsWith('/api/v1/progress/'),progress],
 [path=>path.startsWith('/api/v1/assistant/'),assistant],
 [path=>path==='/api/v1/conversations/from-analysis',analysisImport],
 [path=>path.startsWith('/api/v1/community/'),community],
 [path=>path==='/api/v1/preferences'||path==='/api/v1/recommendations'||path.startsWith('/api/v1/knowledge/'),discovery],
 [path=>path==='/api/v1/account/register',registration],
 [path=>path==='/api/v1/conversations'||path.startsWith('/api/v1/conversations/')||path==='/api/v1/account/delete',conversations],
 [path=>path==='/api/v1/history'||path==='/api/v1/history/clear'||path==='/api/v1/logout',history],
 [path=>path==='/api/v1/analyze',vision],
];
export async function dispatch(ctx){
 const route=routes.find(([matches])=>matches(ctx.path||''));
 return route?route[1](ctx):ctx.json(404,{error:'Not found.'});
}
