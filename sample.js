(function(g){
function sample(){
 const days=['MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY'];
 const S={school:'SAMPLE SECONDARY SCHOOL',term:'TEACHING TIMETABLE',
 periods:[['7:20-8:40'],['8:40-10:00','BREAK'],['10:20-11:40'],['11:40-1:00','LUNCH'],['2:00-3:20'],['3:20-4:40'],['4:40-5:30']].map(([time,after])=>({time,after:after||''})),
 days:days.map(name=>({name,open:[1,1,1,1,1,1,1]})),
 classes:['S1A','S1B','S2A','S2B','S3A','S3B','S4A','S4B'],morning:['MTC','PHY','CHEM','BIO'],
 fixed:[{name:'ASSEMBLY',d:'MONDAY',p:0,classes:[]},{name:'DEBATE',d:'FRIDAY',p:5,classes:[]},{name:'CLASS MEETING',d:'TUESDAY',p:6,classes:[]}].concat(days.slice(0,5).filter(d=>d!=='TUESDAY').map(d=>({name:'SKILLS',d,p:6,classes:[]}))).concat([{name:'SKILLS',d:'SATURDAY',p:6,classes:[]},{name:'PHYSICAL EXERCISE',d:'SATURDAY',p:5,classes:[]}]),
 teachers:[],shared:[],lessons:[],max:6};
 const lo=['S1A','S1B','S2A','S2B'],hi=['S3A','S3B','S4A','S4B'];
 const T=(ini,name,perDay,subs,off)=>S.teachers.push({id:ini,ini,name,perDay,days:days.filter(d=>!(off||[]).includes(d.slice(0,3))),subjects:subs.map(([s,classes])=>({s,classes:[...classes],dbl:false}))});
 T('AK','A. Kato',4,[['MTC',lo]]);T('BN','B. Namara',5,[['MTC',hi],['PHY',lo]]);T('CO','C. Okello',4,[['ENG',lo]],['SAT']);T('DN','D. Nansubuga',4,[['ENG',hi]]);
 T('EM','E. Mugisha',4,[['BIO',S.classes]],['MON','TUE']);T('HT','H. Tumwine',5,[['CHEM',lo],['PHY',hi]]);T('JW','J. Wasswa',5,[['CHEM',hi],['GEOG',lo]]);
 T('GS','G. Ssali',5,[['HIST',S.classes]],['THU','FRI']);
 S.shared.push({id:'X1',classes:['S3A','S3B'],parts:[{s:'ENT',t:'AK'},{s:'ART',t:'EM'}],n:2,dbl:false});
 return S}
g.sample=sample;})(typeof window!=='undefined'?window:globalThis);
