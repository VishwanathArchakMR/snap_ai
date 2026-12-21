const DAY=86400000;
const dateOf=ms=>new Date(ms).toISOString().slice(0,10);
const offset=(date,n)=>dateOf(Date.parse(date+'T00:00:00Z')+n*DAY);
export function createWellness({read,write,fail,now=Date.now}){
 const owner=(s,u)=>s.users.find(x=>x.id===u)||fail(404,'Account not found.');
 const data=(s,u)=>owner(s,u).wellness||{days:[],activityGoal:null};
 const dateValid=(date,today)=>typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date+'T00:00:00Z'))&&dateOf(Date.parse(date+'T00:00:00Z'))===date&&date<=today&&date>=offset(today,-89);
 const minutes=(v,max)=>v===null||(Number.isInteger(v)&&v>=0&&v<=max);
 function snapshot(u){
  const today=dateOf(now()),d=data(read(),u),days=d.days.filter(x=>dateValid(x.date,today)).sort((a,b)=>b.date.localeCompare(a.date));
  const week=Array.from({length:7},(_,i)=>{const date=offset(today,i-6),entry=days.find(x=>x.date===date);return {date,activityMinutes:entry?.activityMinutes??null,sleepMinutes:entry?.sleepMinutes??null};});
  const activity=week.filter(x=>x.activityMinutes!==null),sleep=week.filter(x=>x.sleepMinutes!==null);
  return {today,activityGoal:d.activityGoal,days:structuredClone(days),week,summary:{activityMinutes:activity.reduce((n,x)=>n+x.activityMinutes,0),activityDaysLogged:activity.length,sleepDaysLogged:sleep.length,averageSleepMinutes:sleep.length?Math.round(sleep.reduce((n,x)=>n+x.sleepMinutes,0)/sleep.length):null,goalDays:d.activityGoal===null?null:activity.filter(x=>x.activityMinutes>=d.activityGoal).length},notice:'Self-reported records, UTC dates, missing values are not zero. No health assessment or medical advice.'};
 }
 function change(u,action,b){
  const today=dateOf(now()),next=structuredClone(read()),account=owner(next,u);account.wellness=data(next,u);const d=account.wellness;
  if(action==='clear'){if(b.confirm!==true)fail(400,'Confirm clearing wellness records.');delete account.wellness;}
  else if(action==='goal'){
   if(b.activityGoal!==null&&(!Number.isInteger(b.activityGoal)||b.activityGoal<1||b.activityGoal>1440))fail(400,'Set your own activity goal in whole minutes or clear it.');
   d.activityGoal=b.activityGoal;
  }else{
   if(!dateValid(b.date,today))fail(400,'Select a real date in the last 90 UTC days.');
   const old=d.days.find(x=>x.date===b.date);
   if(b.revision!==(old?.revision??0))fail(409,'Record changed. Refresh before editing.');
   if(action==='delete'){if(!old)fail(404,'Record not found.');d.days=d.days.filter(x=>x.date!==b.date);}
   else if(action==='save'){
    if(!minutes(b.activityMinutes,1440)||!minutes(b.sleepMinutes,1440)||typeof b.mealNote!=='string'||b.mealNote.length>500||b.mealNote.includes('\0'))fail(400,'Use whole minutes from 0 to 1440 or leave blank; meal note up to 500 characters.');
    if(b.activityMinutes===null&&b.sleepMinutes===null&&!b.mealNote.trim())fail(400,'Enter at least one record.');
    if(b.save!==true)fail(400,'Confirm saving this private wellness record.');
    d.days=d.days.filter(x=>dateValid(x.date,today)&&x.date!==b.date);
    d.days.push({date:b.date,activityMinutes:b.activityMinutes,sleepMinutes:b.sleepMinutes,mealNote:b.mealNote.trim(),revision:(old?.revision??0)+1});
   }else fail(404,'Unknown wellness action.');
  }
  write(next);return snapshot(u);
 }
 return {snapshot,change};
}
