/* PracticePedia library: search within the page */
{
const q=document.getElementById('q'),list=[...document.querySelectorAll('#entries .entry')],count=document.getElementById('count'),empty=document.getElementById('empty');
const base=count?count.textContent:'';
const run=()=>{const words=q.value.toLowerCase().trim().split(/\s+/).filter(Boolean);let n=0;
 list.forEach(el=>{const hit=words.every(w=>el.dataset.text.includes(w));el.hidden=!hit;if(hit){n++;el.classList.add('in')}});
 count.textContent=words.length?`${n} of ${list.length} pieces match`:base;empty.hidden=n>0};
if(q){q.addEventListener('input',run);try{const s=new URLSearchParams(location.search).get('q');if(s){q.value=s;run()}}catch(e){}}
}
