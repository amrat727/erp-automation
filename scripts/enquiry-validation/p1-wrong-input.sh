# Wrong-input checks on Add Enquiry, saves BLOCKED (BLOCK=1). Result per case in scratch/enq23/p1-N*.json
B='"source":"Phone","name":"Sara Thomas","email":"sara.thomas@example.invalid","subject":"Dubai city break"'
run() { BLOCK=${BLOCK-1} SPEC="$1" node scripts/enquiry-validation/p1-create.mjs > /dev/null 2>&1; node -e "const o=require('./scratch/enq23/p1-'+process.argv[1]+'.json'); const sent=o.blocked.some(l=>/POST \/crm\/enquiries/.test(l))||!!o.post; const st=o.post?(" HTTP "+o.post.status+" "+o.post.res.slice(0,160)):""; const after=(o.formAfter||'').split('\n').filter(l=>/required|must|invalid|valid|before|after|least|cannot|can.t|negative|greater|less|enter|max|long/i.test(l)).join(' / '); console.log(process.argv[1]+' | sent to server: '+(sent?"YES"+st:"no")+' | open: '+o.dialogOpen+' | msgs: '+(after||'-')+' | toast: '+(o.toast||'').replace(/[| ]+/g,' ').slice(0,120)+(o.error?' | ERR '+o.error.slice(0,120):''))" "$2"; }
run '{"key":"N1"}' N1
run "{\"key\":\"N2\",$B,\"from\":\"14 Feb 2027\",\"to\":\"10 Feb 2027\"}" N2
run "{\"key\":\"N3\",$B,\"from\":\"01 Dec 2026\",\"to\":\"05 Dec 2026\"}" N3
run "{\"key\":\"N4\",$B,\"adults\":0}" N4
run "{\"key\":\"N5\",$B,\"budget\":-500,\"currency\":\"AED\"}" N5
run '{"key":"N6","source":"Phone","name":"Sara Thomas","email":"sara.thomas@","subject":"Dubai city break"}' N6
run "{\"key\":\"N7\",$B,\"phone\":\"call me after 6pm\"}" N7
run "{\"key\":\"N8\",$B,\"budget\":3000}" N8
run "{\"key\":\"N9\",$B,\"adults\":1,\"infants\":3}" N9
