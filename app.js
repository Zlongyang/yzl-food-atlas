'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
  const db = window.FOOD_ATLAS;
  if (!db) { $('cards').innerHTML='<p class="blank">缺少数据快照。请在项目目录运行 tools/refresh.ps1。</p>'; return; }
  const {catalog,players,quests}=db, foods=catalog.foods, byId=new Map(foods.map(f=>[f.id,f]));
  const ftb=quests.quests, adv=players.advancementDefinitions, qById=new Map(), related=new Map();
  const foodQuests=ftb.filter(q=>q.foodRelated!==false);
  const foodAdvancements=adv.filter(a=>a.foodRelated!==false);
  const advByFood=new Map(), links=new Map(quests.advancements.map(a=>[a.id,a]));
  for(const a of foodAdvancements){
    const criteria=Object.values(a.criterionInfo||links.get(a.id)?.criteria||{});
    for(const id of new Set(criteria.flatMap(c=>c.items||[]))){
      if(!advByFood.has(id))advByFood.set(id,[]);
      advByFood.get(id).push(a);
    }
  }
  for(const q of ftb){ qById.set(q.id,q); for(const id of q.items){ if(!related.has(id)) related.set(id,[]); related.get(id).push(q); } }
  const trackable=f=>f.kind!=='placed' && f.evidence!=='placed' && f.trackable!==false;
  const denominator=foods.filter(trackable).length;
  const names = new Intl.Collator('zh-CN',{numeric:true});
  const heroFoods=['farmersdelight:roast_chicken','farmersdelight:apple_pie_slice','farmersdelight:stuffed_pumpkin','farmersdelight:salmon_roll','farmersdelight:dumplings','farmersdelight:vegetable_noodles','minecraft:golden_carrot','farmersdelight:hamburger','farmersdelight:fruit_salad','farmersdelight:honey_cookie','farmersdelight:bacon_and_eggs','minecraft:bread'];
  const order=new Map(heroFoods.map((id,i)=>[id,i]));
  const arranged=[...foods].sort((a,b)=>(order.get(a.id)??100)-(order.get(b.id)??100)||Number(!!b.icon)-Number(!!a.icon)||names.compare(a.name,b.name));
  const books = {
    items: {label:'全部物品',title:'全部物品',entries:db.items?.entries||[],featured:['minecraft:crafting_table','minecraft:diamond_pickaxe','minecraft:redstone','minecraft:iron_ingot','minecraft:diamond','minecraft:compass']},
    crops: {label:'可种作物', title:'作物种植图鉴', search:'作物、收获物、模组或物品 ID', entries:db.crops?.entries||[], featured:['minecraft:wheat_seeds','minecraft:carrot','minecraft:oak_sapling','farmersdelight:tomato_seeds','minecraft:sweet_berries','minecraft:pumpkin_seeds']},
    foods: {label:'食物', title:'食物百科', search:'食物、模组或物品 ID', entries:arranged, featured:heroFoods},
    curios: {label:'饰品', title:'饰品图鉴', search:'饰品、槽位、模组或物品 ID', entries:db.curios?.entries||[], featured:['artifacts:night_vision_goggles','artifacts:flame_pendant','enigmaticlegacy:enigmatic_amulet','artifacts:cloud_in_a_bottle','artifacts:feral_claws']}
  };
  const hasArt=item=>!!(item.icon||item.sprite);
  function artwork(item){
    if(item.icon)return '<img loading="lazy" alt="" src="'+esc(item.icon)+'">';
    const sprite=item.sprite;
    if(!sprite)return '';
    const {src,x,y}=sprite;
    if(typeof src!=='string'||!/^icons\/_registry\/[\w./-]+\.png$/.test(src)||
       !Number.isInteger(x)||!Number.isInteger(y)||x<0||x>15||y<0||y>15)return '';
    return '<span class="atlas-sprite" aria-hidden="true" style="background-image:url('+esc(src)+');background-position:'+x*100/15+'% '+y*100/15+'%"></span>';
  }
  for(const [key,book] of Object.entries(books)){
    if(key!=='foods'){
      const priority=new Map(book.featured.map((id,i)=>[id,i]));
      book.entries=[...book.entries].sort((a,b)=>(priority.get(a.id)??100)-(priority.get(b.id)??100)||Number(hasArt(b))-Number(hasArt(a))||names.compare(a.name,b.name));
    }
    book.byId=new Map(book.entries.map(x=>[x.id,x]));
    book.cover=book.entries.find(hasArt);
    book.mods=[...new Set(book.entries.map(x=>x.mod))].sort(names.compare);
    book.facets=new Map();
    for(const entry of book.entries){
      if(key==='curios')for(const slot of entry.slots||[])book.facets.set(slot.id,slot.name);
      else if(entry.category)book.facets.set(entry.category,entry.category);
    }
  }
  function knownBook(key){return Object.hasOwn(books,key)?key:'foods';}
  function itemSearchDetails(item,book){
    if(book==='curios')return [wearableDescription(item),...item.attributes.map(a=>a.text),
      ...(item.effectSettings||[]).map(s=>s.name+' '+s.value),...item.slots.map(s=>s.id+' '+s.name)];
    if(book==='crops')return [item.block?.id,item.block?.name,...(item.substrates||[]),...(item.harvest||[]).map(h=>h.name+' '+h.id)];
    if(book==='foods')return [item.tooltip,...(item.effects||[]).map(e=>e.name)];
    return [item.tooltip];
  }
  const itemIndex=new Map();
  for(const bookKey of ['crops','foods','curios','items']){
    const book=books[bookKey];
    for(const item of book.entries){
      let hit=itemIndex.get(item.id);
      if(!hit){
        hit={item,books:[],terms:new Set([item.id,item.mod,item.modId])};
        itemIndex.set(item.id,hit);
      }
      hit.books.push(bookKey);
      if(bookKey==='items'&&(!hasArt(hit.item)||hasArt(item)))hit.item=item;
      hit.terms.add(item.name);
      if(item.englishName)hit.terms.add(item.englishName);
      hit.terms.add(item.category);
      hit.terms.add(book.label);
      for(const text of itemSearchDetails(item,bookKey))if(text)hit.terms.add(text);
    }
  }
  const searchItems=[...itemIndex.values()].map(({item,books,terms})=>({
    item,books,name:item.name.toLowerCase(),path:item.id.split(':')[1],keywords:[...terms].join(' ').toLowerCase()
  })).sort((a,b)=>names.compare(a.name,b.name));
  const articleLabel=key=>key==='items'?'物品详情':books[key].label;
  let matchPage=1;
  function showItemSearch(){
    const query=$('item-search').value.trim().toLowerCase();
    $('collection').hidden=!!query;
    $('item-results').hidden=!query;
    $('clear-item-search').hidden=!query;
    if(!query)return;
    const words=query.split(/\s+/);
    const ranked=[[],[],[],[]];
    for(const hit of searchItems){
      if(!words.every(word=>hit.keywords.includes(word)))continue;
      const {item,name,path}=hit;
      let rank=3;
      if(query===name||query===item.id||query===path)rank=0;
      else if(name.startsWith(query)||path.startsWith(query))rank=1;
      else if(name.includes(query)||item.id.includes(query))rank=2;
      ranked[rank].push(hit);
    }
    const matches=ranked.flat();
    const size=24,pages=Math.max(1,Math.ceil(matches.length/size));
    matchPage=Math.max(1,Math.min(matchPage,pages));
    $('item-match-count').textContent=matches.length.toLocaleString('zh-CN')+' 种物品';
    $('item-matches').innerHTML=matches.slice((matchPage-1)*size,matchPage*size).map(({item,books:available})=>{
      const details=available.map(key=>'<button data-hit-book="'+esc(key)+'" data-hit-id="'+esc(item.id)+'" aria-label="'+esc(item.name+' · '+articleLabel(key))+'">'+articleLabel(key)+'</button>').join('');
      const wearable=books.curios.byId.get(item.id);
      return '<article class="item-hit">'+visual(item,false,false)+'<div><button class="hit-name" data-hit-book="'+available[0]+'" data-hit-id="'+esc(item.id)+'">'+esc(item.name)+'</button><small>'+esc(item.mod)+'</small><code>'+esc(item.id)+'</code><div class="hit-books">'+details+'</div>'+(wearable?wearableCardFacts(wearable,'all'):'')+'</div></article>';
    }).join('')||'<p class="blank">没有找到这个物品。可尝试名称的一部分或物品 ID。</p>';
    $('item-pager').innerHTML=pages>1?'<button data-hit-page="-1" '+(matchPage===1?'disabled':'')+'>上一页</button><span>'+matchPage+' / '+pages+'</span><button data-hit-page="1" '+(matchPage===pages?'disabled':'')+'>下一页</button>':'';
  }
  function clearItemSearch(){
    if(!$('item-search').value)return;
    $('item-search').value='';matchPage=1;showItemSearch();
  }
  const cropForFood=new Map();
  for(const crop of books.crops.entries){
    for(const id of new Set([crop.id,...(crop.harvest||[]).map(item=>item.id)])){
      if(!byId.has(id))continue;
      if(!cropForFood.has(id))cropForFood.set(id,[]);
      cropForFood.get(id).push(crop);
    }
  }
  const date=s=>new Date(s).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
  const tint=['#e9eddc','#f3e8d9','#e8eddf','#f2e4d8','#e9e9da','#e4ece5','#ede5de'];
  function hash(s){let v=2166136261;for(const c of s)v=Math.imul(v^c.charCodeAt(0),16777619);return v>>>0;}
  function avatar(name){
    const seed=hash(name),c=document.createElement('canvas'); c.width=c.height=10;const g=c.getContext('2d');
    const r=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h);};
    const skin=['#d09b72','#bb8964','#dda780','#d3a778'][seed%4], hair=['#5b4738','#57392c','#8e633e','#604e50','#433c35'][seed%5];
    r(0,0,10,10,['#cccfac','#ddc5ac','#aac5ae','#c9bfcd'][seed%4]);r(1,1,8,9,skin);r(1,1,8,3,hair);
    r(1,4,1,2,hair);r(2+(seed%3),3,3,2,hair);r(8,4,1,1,hair);r(2,6,2,1,'#fff0cd');r(6,6,2,1,'#fff0cd');r(3,6,1,1,hair);r(6,6,1,1,hair);r(4,8,2,1,'#a06e56');return c.toDataURL();
  }
  const initial=new URLSearchParams(location.hash.slice(1));
  const firstBook=initial.get('view')==='wiki'||initial.has('book')?knownBook(initial.get('book')):books.items.entries.length?'items':'foods';
  const state={view:['wiki','tasks','journal'].includes(initial.get('view'))?initial.get('view'):'journal',book:firstBook,name:initial.get('player')||'linbelin',group:'',filter:'all',query:'',page:1,sort:'default'};
  if(initial.has('filter'))state.filter=initial.get('filter');
  let p,currentEaten,eaten,eatenEvidence,crafted,craftedHistory,team,complete,taskDone,awards;
  function choose(){
    p=players.players.find(x=>x.name===state.name)||players.players[0];state.name=p.name;
    currentEaten=p.eaten?new Set(p.eaten):null;eatenEvidence=new Set(p.eatenEvidence||[]);
    eaten=currentEaten||eatenEvidence.size?new Set([...(currentEaten||[]),...eatenEvidence]):null;
    crafted=p.crafted;craftedHistory=p.craftedHistory||{};
    team=quests.teams.find(t=>t.members.includes(p.uuid));complete=team?.known?new Set(team.completed):null;taskDone=new Set(team?.completedTasks||[]);
    awards=p.sourceStatus?.advancements==='ok'?new Map((p.advancements||p.foodAdvancements||[]).map(a=>[a.id,a])):null;
  }
  function hasCrafted(id){return crafted?.[id]>0||craftedHistory[id]>0;}
  function craftingRecord(id){
    if(craftedHistory[id]>0){
      const current=crafted?'现场累计制作 '+Number(crafted[id]||0)+' 件':'现场制作数量未知';
      return current+' · 历史记录至少制作 '+Number(craftedHistory[id])+' 件';
    }
    if(!crafted)return '制作统计未知';
    return crafted[id]>0?'累计制作 '+Number(crafted[id])+' 件':'无制作记录';
  }
  function playerFoodRecord(f){
    let label=consumption(f);
    if(currentEaten?.has(f.id))label+='（生活调味料清单）';
    else if(eatenEvidence.has(f.id))label+=currentEaten?'（现场食用清单未列）':'（现场食用清单未知）';
    return esc(label+' · '+craftingRecord(f.id));
  }
  function permalink(food, entry, detailBook){
    const u=new URLSearchParams({view:detailBook?'wiki':state.view,player:state.name});
    if(detailBook||state.view==='wiki')u.set('book',detailBook||state.book);
    if(!detailBook&&state.filter!=='all')u.set('filter',state.filter);
    if(food)u.set('food',food);
    if(entry)u.set('entry',entry);
    history.replaceState(null,'','#'+u);
  }
  const stat=(label,value)=>'<div class="stat"><small>'+label+'</small><strong>'+esc(value??'—')+'</strong><em>项</em></div>';
  function heading(){
    const av=players.players; $('people-count').textContent=av.length+' 人';
    $('players').innerHTML=av.map(x=>{
      const count=new Set([...(x.eaten||[]),...(x.eatenEvidence||[])]).size;
      const text=x.eaten||count?'已证实吃过 '+count+' 种':'记录未取得';
      return '<button class="traveler '+(x===p?'active':'')+'" data-player="'+esc(x.name)+'" aria-pressed="'+(x===p)+'"><img class="avatar" alt="" src="'+avatar(x.name)+'"><span><b>'+esc(x.name)+'</b><small>'+text+'</small></span></button>';
    }).join('');
    $('updated').textContent=date(players.updatedAt)+' · 北京时间';
    const ec=eaten?foods.filter(f=>eaten.has(f.id)).length:null;
    const playerDenominator=denominator+(eaten?foods.filter(f=>!trackable(f)&&eaten.has(f.id)).length:0);
    const craftedFoods=foods.filter(f=>hasCrafted(f.id)).length;
    const completedFoodQuests=complete?foodQuests.filter(q=>complete.has(q.id)).length:null;
    $('summary').innerHTML='<div><div class="kicker">玩家进度</div><div class="summaryname">'+esc(p.name)+'</div><div class="track"><i style="width:'+((ec||0)*100/Math.max(1,playerDenominator))+'%"></i></div></div><div class="stats">'+stat('已品尝食物',!currentEaten&&ec?'至少 '+ec:ec)+stat('有制作记录',crafted?craftedFoods:craftedFoods?'至少 '+craftedFoods:null)+stat('团队食物任务',completedFoodQuests)+'</div>';
    for(const b of document.querySelectorAll('nav button')){const yes=b.dataset.view===state.view;b.classList.toggle('active',yes);b.setAttribute('aria-pressed',yes);}
    const task=state.view==='tasks',wiki=state.view==='wiki',book=books[state.book];
    $('page-title').textContent=wiki?'整合包百科':'食旅手记';
    $('page-description').textContent=wiki?'查整合包物品、制作配方、作物种植条件和饰品佩戴槽位。':'翻开每位旅人的饮食记录，找出下一道想尝的料理。';
    $('section-type').hidden=wiki;
    $('section-type').textContent=task?'QUEST JOURNAL':'FOOD INDEX';
    $('section-title').textContent=task?'任务与成就':wiki?book.title:'玩家饮食图鉴';
    $('search').placeholder=task?'搜索任务、章节或进度名称':wiki?'在'+book.label+'中搜索':'搜索'+books.foods.search;
    $('summary').classList.toggle('books',wiki);
    if(wiki){
      $('summary').innerHTML=Object.entries(books).map(([key,b])=>'<button class="book-tab" data-book="'+key+'" aria-pressed="'+(key===state.book)+'">'+
        (b.cover?artwork(b.cover):'')+'<span><b>'+b.label+'</b><small>'+b.entries.length.toLocaleString('zh-CN')+' 条</small></span></button>').join('');
    }
    else if(ec!==null)$('summary').querySelector('.track').insertAdjacentHTML('afterend','<small class="completion">'+(currentEaten?(ec*100/playerDenominator).toFixed(1)+'% · '+ec+' / '+playerDenominator+' 种':'成就证实 '+ec+' 种 · 现场清单未知')+'</small>');
    if(!task)groupOptions(wiki?book.mods:books.foods.mods,'全部模组');
    $('search').value=state.query;$('order').value=state.sort;
  }
  function groupOptions(groups,label){
    if(!groups.includes(state.group))state.group='';
    $('group').innerHTML='<option value="">'+label+'</option>'+groups.map(g=>'<option value="'+esc(g)+'">'+esc(g)+'</option>').join('');
    $('group').value=state.group;
  }
  function consumption(f){
    if(currentEaten?.has(f.id))return '已吃过';
    if(eatenEvidence.has(f.id))return '成就证实已吃';
    if(f.kind==='placed')return '摆盘食物';
    if(!trackable(f))return '食用记录未知';
    return currentEaten?'未吃过':'记录未知';
  }
  function visual(f,large=false,showConsumption=true){const image=artwork(f)||'<span class="placeholder" aria-hidden="true">'+esc((f.name||f.category||'物').slice(0,1))+'</span>';return '<div class="'+(large?'bigart':'art')+'" style="--tint:'+tint[hash(f.id)%tint.length]+'">'+image+(!large&&showConsumption?'<span class="badge '+(eaten?.has(f.id)?'yes':'')+'">'+(eaten?.has(f.id)?'✓ ':'')+consumption(f)+'</span>':'')+'</div>';}
  const labels={all:'全部',missing:'未吃过',eaten:'已吃过',crafted:'已制作',unmade:'无制作记录',placed:'摆盘食物',custom:'特殊食饮',team:'饮食团队任务',allteams:'全部团队任务',pending:'待完成',done:'已完成',adv:'饮食个人成就',alladv:'全部个人成就'};
  const foodLabel=id=>byId.get(id)?.name||id;
  const slotOrder=['head','back','ring','necklace','hands','bracelet','belt','charm','feet'];
  function filterControls(task,wiki,book){
    if(wiki&&!book.facets.size){$('filters').innerHTML='';return;}
    const filters=wiki?[...book.facets].sort(([idA,labelA],[idB,labelB])=>{
      if(state.book==='curios'){
        const a=slotOrder.indexOf(idA),b=slotOrder.indexOf(idB);
        if(a!==b)return (a<0?100:a)-(b<0?100:b);
      }
      return names.compare(labelA,labelB);
    }):(task?['team','adv','pending','done','allteams','alladv']:['missing','eaten','crafted','unmade','placed',...(catalog.coverage.kinds?.custom?['custom']:[])]).map(k=>[k,labels[k]]);
    filters.unshift(['all',task?'饮食任务与成就':'全部']);
    const buttons=filters.length>14?filters.slice(0,8):filters;
    let markup=buttons.map(([key,label])=>'<button data-filter="'+esc(key)+'" class="'+(key===state.filter?'active':'')+'" aria-pressed="'+(key===state.filter)+'">'+esc(label)+'</button>').join('');
    if(buttons.length<filters.length){
      markup+='<select id="more-facets" aria-label="'+(state.book==='curios'?'完整槽位列表':'完整分类列表')+'">'+filters.map(([id,label])=>'<option value="'+esc(id)+'" '+(state.filter===id?'selected':'')+'>'+esc(id==='all'?(state.book==='curios'?'全部槽位':'全部分类'):label)+'</option>').join('')+'</select>';
    }
    $('filters').innerHTML=markup;
  }
  function matchesItem(item,query,filter){
    if(state.group && state.group!==item.mod)return false;
    const wiki=state.view==='wiki';
    if(wiki && filter!=='all'){
      if(state.book==='curios'){
        if(!item.slots.some(s=>s.id===filter))return false;
      }else if(item.category!==filter)return false;
    }
    if(query){
      const fields=[item.name,item.englishName,item.id,item.mod,item.modId,item.category];
      fields.push(...itemSearchDetails(item,wiki?state.book:'foods'));
      if(!fields.join(' ').toLowerCase().includes(query))return false;
    }
    if(wiki)return true;
    switch(filter){
      case 'missing': return consumption(item)==='未吃过';
      case 'eaten': return eaten?.has(item.id);
      case 'crafted': return hasCrafted(item.id);
      case 'unmade': return crafted && !hasCrafted(item.id);
      case 'placed': return item.kind==='placed';
      case 'custom': return item.kind==='custom';
      default: return true;
    }
  }
  function wearableAttributes(entry, slotId='all'){
    const groups=new Map();
    for(const attribute of entry.attributes||[]){
      const slots=attribute.slots?.length?attribute.slots:entry.slots.map(s=>s.id);
      if(slotId!=='all'&&!slots.includes(slotId))continue;
      const label=attribute.text||attribute.name;
      if(!label)continue;
      if(!groups.has(label))groups.set(label,new Set());
      for(const id of slots)groups.get(label).add(id);
    }
    return [...groups].map(([label,slots])=>({
      label,
      scope:slotId==='all'&&slots.size<entry.slots.length
        ? [...slots].map(id=>books.curios.facets.get(id)||id).join('、') : ''
    }));
  }
  function wearableDescription(entry){
    return (entry.tooltip||'').replace(/<(?:br2?|clear)\s*\/>/gi,'\n')
      .replace(/<&[\da-fk-or]>/gi,'').replace(/<percent\/>/gi,'%').replace(/<playername>/gi,'玩家').trim();
  }
  function wearableCardFacts(entry,slot=state.filter){
    const attributes=wearableAttributes(entry,slot);
    const description=wearableDescription(entry);
    const settings=entry.effectSettings||[];
    const values=attributes.map(({label,scope})=>'<span class="wearable-value">'+esc(label)+
      (scope?' <span class="wearable-scope">（'+esc(scope)+'）</span>':'')+'</span>').join('');
    const empty=!values&&!settings.length&&(!description||entry.attributes?.length)
      ?'<span class="wearable-empty">'+(slot!=='all'&&entry.attributes?.length?'此槽位暂无数值记录':'暂无佩戴属性记录')+'</span>':'';
    const note=description?'<span class="wearable-description">'+esc(description)+'</span>':'';
    const effects=settings.length?'<div class="effect-settings"><b>效果与配置</b>'+settings.map(s=>'<span>'+esc(s.name)+' · '+esc(s.value)+'</span>').join('')+'</div>':'';
    return '<div class="wearable-facts">'+values+empty+effects+note+'</div>';
  }
  function itemCard(item, encyclopediaEntry){
    const attr=encyclopediaEntry?'data-entry':'data-food';
    const wearable=encyclopediaEntry&&books.curios.byId.get(item.id);
    let caption=item.mod;
    if(encyclopediaEntry&&state.book!=='items'){
      const category=item.category||books[state.book].label;
      caption=category+' · '+item.mod;
    }
    const extra=state.book==='items'&&encyclopediaEntry?'<code class="card-id">'+esc(item.id)+'</code>':'';
    return '<button class="food'+(wearable?' wearable-card':'')+'" '+attr+'="'+esc(item.id)+'">'+visual(item,false,!encyclopediaEntry)+'<div class="cardtext"><b>'+esc(item.name)+'</b><small title="'+esc(caption)+'">'+esc(caption)+'</small>'+extra+(wearable?wearableCardFacts(wearable,state.book==='curios'?state.filter:'all'):'')+'</div></button>';
  }
  function render(){
    const task=state.view==='tasks',query=state.query.trim().toLowerCase(),filter=state.filter;
    const wiki=state.view==='wiki',book=books[wiki?state.book:'foods'];
    filterControls(task,wiki,book);
    let list;
    if(!task)list=book.entries.filter(f=>matchesItem(f,query,filter));
    if(task){
      const scope=filter==='allteams'?ftb:foodQuests;
      const onlyPersonal=filter==='adv'||filter==='alladv';
      const groups=onlyPersonal?[]:[...new Set(scope.map(q=>q.chapter))].sort(names.compare);
      const includeAdv=filter!=='team'&&filter!=='allteams';
      if(includeAdv)groups.push('个人成就');
      groupOptions(groups,'全部章节');
      const qs=onlyPersonal?[]:scope.map(q=>({id:q.id,name:q.title,group:q.chapter,done:complete?complete.has(q.id):null,kind:'ftb'}));
      const as=includeAdv?(filter==='alladv'?adv:foodAdvancements).map(a=>({id:a.id,name:a.title,group:'个人成就',done:awards?!!awards.get(a.id)?.done:null,kind:'adv'})):[];
      list=[...qs,...as].filter(q=>(!state.group||q.group===state.group)&&(!query||[q.id,q.group,q.name].join(' ').toLowerCase().includes(query))&&(filter==='done'?q.done===true:filter==='pending'?q.done===false:true));
    }
    if(state.sort==='name')list.sort((a,b)=>names.compare(a.name,b.name));
    const size=24,n=Math.max(1,Math.ceil(list.length/size)); state.page=Math.min(state.page,n);
    $('section-count').textContent=list.length.toLocaleString('zh-CN')+(task?' 项':' 种');const page=list.slice((state.page-1)*size,state.page*size);
    $('cards').innerHTML=page.map(x=>task?'<button class="quest questwide" data-task="'+esc(x.id)+'" data-kind="'+x.kind+'"><span>'+esc(x.group)+'</span><b>'+esc(x.name)+'</b><small>'+(x.kind==='ftb'?'团队任务':'个人成就')+' · '+(x.done===null?'进度未知':x.done?'✓ 已完成':'待完成')+'</small></button>':itemCard(x,wiki&&state.book!=='foods')).join('')||'<p class="blank">没有符合条件的记录。</p>';
    if(wiki&&!book.entries.length)$('cards').innerHTML='<p class="blank">本份快照暂未收录'+book.label+'数据。</p>';
    $('pager').innerHTML='<button data-page="-1" '+(state.page===1?'disabled':'')+'>上一页</button><span>'+state.page+' / '+n+'</span><button data-page="1" '+(state.page===n?'disabled':'')+'>下一页</button>';
  }
  const bullets=items=>'<ul>'+items.map(v=>'<li>'+esc(v)+'</li>').join('')+'</ul>';
  const d=$('detail');
  function modal(html){$('dialogbody').innerHTML='<button class="close" aria-label="关闭">×</button>'+html;const h2=$('dialogbody').querySelector('h2');if(h2){h2.id='dialog-title';d.setAttribute('aria-labelledby',h2.id);}if(!d.open)d.showModal();d.scrollTop=0;}
  const percent=new Intl.NumberFormat('zh-CN',{style:'percent',maximumFractionDigits:4});
  const recipeRows=recipes=>recipes.map(r=>{
    const chance=Number.isFinite(r.chance)&&r.chance>=0&&r.chance<=1?' · 基础概率 '+percent.format(r.chance):'';
    const rolls=r.rolls?.length?r.rolls.map(x=>esc(x.count)+' 件（基础概率 '+percent.format(x.chance)+'）').join('、'):'';
    const yieldText=rolls?' · 分项判定':' × '+esc(r.count)+chance;
    return '<div class="recipe"><b>'+esc(r.station)+yieldText+'</b>'+(rolls?'<p>'+rolls+'</p>':'')+'<p>'+esc(r.ingredients?.join('、')||'该配方未公开固定材料')+'</p><code>'+esc(r.id)+'</code></div>';
  }).join('');
  function sourceList(sources){
    if(sources.length<=5)return bullets(sources);
    return bullets(sources.slice(0,4))+'<details><summary>其余 '+(sources.length-4)+' 条获取记录</summary>'+bullets(sources.slice(4))+'</details>';
  }
  function foodLink(item){
    if(byId.has(item.id))return '<button class="linkbtn" data-food="'+esc(item.id)+'">'+esc(item.name)+'</button>';
    const registered=books.items.byId.get(item.id);
    return registered?'<button class="linkbtn" data-hit-book="items" data-hit-id="'+esc(item.id)+'">'+esc(registered.name)+'</button>':esc(item.name||item.id);
  }
  function cropDetails(entry){
    const plant=entry.block;
    const soil=(entry.substrates||[]).map(s=>'<span class="item-tag">'+esc(s)+'</span>').join('');
    const harvest=(entry.harvest||[]).map(item=>'<li>'+foodLink(item)+(item.source?' <small class="meta">· '+esc(item.source)+'</small>':'')+'</li>').join('');
    return '<h3>种植信息</h3><dl class="entry-facts"><dt>种植材料</dt><dd>'+foodLink(entry)+'</dd>'+
      '<dt>种下后</dt><dd>'+(plant?esc(plant.name||plant.id)+' <code>'+esc(plant.id)+'</code>':'未记录对应方块')+'</dd>'+
      '<dt>生长基质</dt><dd>'+(soil||'尚无已核实的基质记录')+'</dd></dl>'+
      '<h3>收获物</h3>'+(harvest?'<ul>'+harvest+'</ul>':'<p>当前快照尚无已核实的收获记录。</p>');
  }
  function curioDetails(entry){
    const stateText={conditional:'有佩戴条件',unlock:'需额外槽位'};
    const slots=entry.slots||[];
    const slotTags=list=>'<div class="slot-tags">'+list.map(s=>'<button data-slot="'+esc(s.id)+'" class="item-tag" title="'+esc(s.id)+'">'+esc(s.name)+(stateText[s.state]?' · '+stateText[s.state]:'')+'</button>').join('')+'</div>';
    const primary=slots.filter(s=>s.kind!=='universal'),others=slots.filter(s=>s.kind==='universal');
    let tags=slotTags(primary);
    if(others.length>6){
      const visible=primary.length?[]:others.slice(0,4),extra=others.slice(visible.length);
      tags+=slotTags(visible)+'<details><summary>展开其余 '+extra.length+' 个通用适配槽位</summary>'+slotTags(extra)+'</details>';
    }else tags+=slotTags(others);
    const attributes=wearableAttributes(entry).map(({label,scope})=>
      '<li>'+esc(label)+(scope?' <small class="meta">· '+esc(scope)+'</small>':'')+'</li>').join('');
    const settings=(entry.effectSettings||[]).map(s=>'<li>'+esc(s.name)+' · '+esc(s.value)+(s.source?' <small class="meta">· '+esc(s.source)+'</small>':'')+'</li>').join('');
    const provenance=entry.descriptionSources?.length?'<details><summary>说明来源</summary>'+bullets(entry.descriptionSources)+'</details>':'';
    const unknown=!attributes&&!settings&&!entry.tooltip?'<p>已确认可装入以上槽位，具体用途和佩戴效果待核实。</p>':'';
    return '<h3>可佩戴槽位</h3>'+tags+(attributes?'<h3>佩戴属性</h3><ul>'+attributes+'</ul>':'')+
      (settings?'<h3>效果与配置</h3><ul>'+settings+'</ul>':'')+
      (entry.tooltip?'<h3>物品说明</h3><p class="entry-tooltip">'+esc(wearableDescription(entry))+'</p>':'')+unknown+provenance;
  }
  function registryDetails(entry){
    const {id}=entry;
    const specialized=itemIndex.get(id).books.filter(key=>key!=='items');
    const links=specialized.map(key=>'<button class="item-tag" data-hit-book="'+key+'" data-hit-id="'+esc(id)+'">'+esc(books[key].title)+'</button>').join('');
    const wearable=books.curios.byId.get(id);
    const tooltip=entry.tooltip||byId.get(id)?.tooltip;
    const properties=[];
    if(entry.englishName)properties.push(['英文名',entry.englishName]);
    if(Number.isInteger(entry.maxStack))properties.push(['最大堆叠',entry.maxStack]);
    if(entry.maxDamage>0)properties.push(['最大耐久',entry.maxDamage]);
    const facts=properties.map(([label,value])=>'<dt>'+label+'</dt><dd>'+esc(value)+'</dd>').join('');
    const playerRecord=byId.has(id)?playerFoodRecord(byId.get(id)):hasCrafted(id)?esc(craftingRecord(id)):'';
    return (facts?'<h3>物品资料</h3><dl class="entry-facts">'+facts+'</dl>':'')+
      (links?'<h3>相关百科</h3><div>'+links+'</div>':'')+
      (playerRecord?'<h3>'+esc(p.name)+' 的记录</h3><p>'+playerRecord+'</p>':'')+
      (wearable?curioDetails(wearable):tooltip?'<h3>物品说明</h3><p class="entry-tooltip">'+esc(wearableDescription({tooltip}))+'</p>':'');
  }
  function entryDetail(id,detailBook){
    const key=detailBook||state.book,book=books[key],entry=book.byId.get(id);
    if(!entry || key==='foods')return;
    const source=db.itemSources?.items?.[id]||{};
    const food=key==='items'?byId.get(id):null;
    const recipes=[...new Map([...(food?.recipes||[]),...(entry.recipes||[]),...(source.recipes||[])].map(r=>[r.id,r])).values()];
    const sources=[...new Set([...(entry.sources||[]),...(source.sources||[]),...(food?.sources||[])])];
    const details=key==='items'?registryDetails(entry):key==='crops'?cropDetails(entry):curioDetails(entry);
    const notes=(entry.notes||[]).length?'<h3>补充说明</h3>'+bullets(entry.notes):'';
    const html='<div class="dialogcontent"><div class="kicker">'+esc(book.label)+' · '+esc(entry.mod)+'</div><h2>'+esc(entry.name)+'</h2><code>'+esc(id)+'</code>'+details+
      '<h3>获取方式</h3>'+(sources.length?sourceList(sources):'<p>战利品表中未查到直接掉落来源。</p>')+
      '<h3>制作配方 · '+recipes.length+'</h3>'+(recipeRows(recipes)||'<p>配方管理器中未查到固定产物配方。</p>')+notes+'</div>';
    permalink(null,id,detailBook);
    modal(visual(entry,true,false)+html);
  }
  function foodDetail(id,detailBook){
    const f=byId.get(id);if(!f)return;
    const recipes=recipeRows(f.recipes);
    const qs=(related.get(id)||[]).map(q=>'<li><button class="linkbtn" data-task="'+esc(q.id)+'" data-kind="ftb">'+esc(q.title)+'</button> · '+(complete?(complete.has(q.id)?'已完成':'待完成'):'未知')+'</li>').join('');
    const sp=f.saturationPoints;
    const properties=f.nutrition==null&&sp==null?'当前数据未提供固定饱食值或饱和度。':
      '饱食值 '+(f.nutrition==null?'未知':esc(f.nutrition)+' 点')+'　饱和度 '+(sp==null?'未知':esc(Number(sp.toFixed(2)))+' 点');
    const customNote=f.kind==='custom'?'<p>此物品采用自定义'+(f.useAction==='drink'?'饮用':'进食')+'机制。可通过玩家食用清单或明确的消费成就核实个人进度。</p>':'';
    permalink(id,null,detailBook);modal(visual(f,true)+'<div class="dialogcontent"><div class="kicker">'+esc(f.mod)+' · '+esc(f.category)+'</div><h2>'+esc(f.name)+'</h2><code>'+esc(id)+'</code><h3>'+esc(p.name)+' 的记录</h3><p>'+playerFoodRecord(f)+'</p>'+customNote+'<h3>食用属性</h3><p>'+properties+'</p><h3>获取方式</h3>'+(f.sources?.length?bullets(f.sources):'<p>当前数据未提供获取途径。</p>')+'<h3>制作配方 · '+f.recipes.length+'</h3>'+(recipes||'<p>整合包中未找到可读取的制作配方。</p>')+(qs?'<h3>关联团队任务</h3><ul>'+qs+'</ul>':'')+'</div>');
    const effectLines=(f.effects||[]).map(e=>e.name+' '+(e.amplifier+1)+' 级 · '+(e.durationTicks/20)+' 秒 · '+(Math.round(e.chance*1000)/10)+'%');
    const traits=[f.alwaysEat?'可随时食用':'',f.fastFood?'快速食用':'',f.meat?'肉类':''].filter(Boolean);
    const info=(f.tooltip?'<p>'+esc(f.tooltip)+'</p>':'')+(traits.length?'<p class="meta">'+traits.join(' · ')+'</p>':'')+(effectLines.length?'<h3>食用效果</h3>'+bullets(effectLines):'');
    if(info)$('dialogbody').querySelector('.dialogcontent h3:nth-of-type(3)').insertAdjacentHTML('beforebegin',info);
    if(f.sources?.length>5){
      const oldList=[...$('dialogbody').querySelectorAll('h3')].find(h=>h.textContent==='获取方式').nextElementSibling;
      oldList.outerHTML=sourceList(f.sources);
    }
    const personal=advByFood.get(id)||[];
    if(personal.length)$('dialogbody').querySelector('.dialogcontent').insertAdjacentHTML('beforeend','<h3>关联个人成就</h3><ul>'+personal.map(a=>'<li><button class="linkbtn" data-task="'+esc(a.id)+'" data-kind="adv">'+esc(a.title)+'</button> · '+(awards?(awards.get(a.id)?.done?'已完成':'待完成'):'进度未知')+'</li>').join('')+'</ul>');
    const plants=cropForFood.get(id)||[];
    if(plants.length)$('dialogbody').querySelector('.dialogcontent').insertAdjacentHTML('beforeend','<h3>关联种植条目</h3><ul>'+plants.map(c=>'<li><button class="linkbtn" data-library="crops" data-entry="'+esc(c.id)+'">'+esc(c.name)+'</button></li>').join('')+'</ul>');
  }
  function taskDetail(id,kind){
    let title,body;
    if(kind==='ftb'){
      const q=qById.get(id);if(!q)return;title=q.title;body='<p>'+esc(q.chapter)+' · 团队共享 · '+(complete?(complete.has(id)?'已完成':'待完成'):'进度未知')+'</p><h3>任务条件</h3>'+q.tasks.map(t=>{
        const goal=t.count??1,done=taskDone.has(t.id)||complete?.has(id)&&q.tasks.length===1;
        const amt=done?goal:(team?.progress?.[t.id]??0);
        return '<div class="recipe"><b>'+esc(t.only_from_crafting?'制作':t.type==='item'?(t.consumeItems?'提交物品':'收集物品'):t.type==='advancement'?'达成进度':t.type)+'</b> · '+(team?.known?esc(amt)+' / '+esc(goal):'未知')+'<p>'+t.items.map(id=>foodLink({id,name:foodLabel(id)})).join('、')+esc(t.advancement||t.criterion||t.stat||t.structure||t.entity||'')+'</p></div>';
      }).join('');
    }else{
      const a=adv.find(x=>x.id===id);if(!a)return;title=a.title;const earned=new Set(awards?.get(id)?.criteria||[]);
      body='<p>'+esc(a.description)+'</p><p class="meta">'+esc(p.name)+' · '+(awards?(awards.get(id)?.done?'已完成':'待完成'):'进度未知')+'</p><h3>条件组</h3>'+bullets((a.requirements||[]).map(group=>(awards?(group.some(k=>earned.has(k))?'✓ ':'○ '):'？ ')+group.map(k=>a.criterionInfo?.[k]?.label||foodLabel(k)).join(' / ')));
    }
    permalink();modal('<div class="dialogcontent"><div class="kicker">'+(kind==='ftb'?'FTB 任务':'个人成就')+'</div><h2>'+esc(title)+'</h2><code>'+esc(id)+'</code>'+body+'</div>');
  }
  function reset(){state.page=1;state.group='';state.query='';state.filter='all';}
  function refresh(){choose();heading();render();permalink();}
  function selectBook(key){
    state.view='wiki';state.book=knownBook(key);
    reset();refresh();
  }
  document.addEventListener('click',ev=>{
    const b=ev.target.closest('button,a.brand');if(!b)return;
    if(b.matches('.brand')||b.dataset.view)clearItemSearch();
    if(b.matches('.brand')){ev.preventDefault();state.view='journal';reset();refresh();}
    else if(b.id==='clear-item-search'){clearItemSearch();$('item-search').focus();}
    else if(b.dataset.hitPage){matchPage+=Number(b.dataset.hitPage);showItemSearch();$('item-search').focus();}
    else if(b.dataset.hitBook){
      const {hitId,hitBook}=b.dataset;
      if(hitBook==='foods')foodDetail(hitId,'foods');else entryDetail(hitId,hitBook);
    }
    else if(b.dataset.view){state.view=b.dataset.view;reset();refresh();}
    else if(b.dataset.book){selectBook(b.dataset.book);}
    else if(b.dataset.player){state.name=b.dataset.player;state.page=1;refresh();}
    else if(b.dataset.filter){state.filter=b.dataset.filter;state.page=1;render();permalink();}
    else if(b.dataset.page){state.page+=Number(b.dataset.page);render();$('browser').scrollIntoView({block:'start'});}
    else if(b.dataset.entry){
      if(!$('item-results').hidden)entryDetail(b.dataset.entry,b.dataset.library);
      else{if(b.dataset.library)selectBook(b.dataset.library);entryDetail(b.dataset.entry);}
    }
    else if(b.dataset.slot){clearItemSearch();d.close();state.view='wiki';state.book='curios';state.filter=b.dataset.slot;state.group='';state.query='';state.page=1;refresh();}
    else if(b.dataset.food){
      if(!$('item-results').hidden)foodDetail(b.dataset.food,'foods');
      else{if(state.view==='wiki'&&state.book!=='foods')selectBook('foods');foodDetail(b.dataset.food);}
    }
    else if(b.dataset.task)taskDetail(b.dataset.task,b.dataset.kind);
    else if(b.classList.contains('close'))d.close();
    else if(b.id==='about'){
      const scope=Object.entries({物品:db.items,作物:db.crops,食物:catalog,饰品:db.curios}).map(([label,section])=>section?.coverage?.method?'<h3>'+label+'百科</h3><p>'+esc(section.coverage.method)+'</p>':'').join('');
      modal('<div class="dialogcontent"><div class="kicker">香草纪元 2.7.1 / 85903</div><h2>数据来源与统计口径</h2><h3>最近采集</h3><p>维护时从服务器读取存档并更新公开页面。玩家数据更新于 '+esc(date(players.updatedAt))+'，任务数据更新于 '+esc(date(quests.generatedAt))+'（北京时间）。</p><h3>饮食与制作</h3><p>“已吃过”来自该角色的生活调味料清单。“成就证实已吃”表示角色已达成明确要求食用该物品的成就条件。两种记录都计入食用进度，同一物品只计一次。</p><p>“已制作”涵盖现场统计以及历史存档中确实制作过的物品。历史数量取可核实的最高记录。部分模组灶台不会写入制作统计。</p><h3>任务与成就</h3><p>FTB 任务属于玩家当前队伍，持有、提交、制作分别按任务条件展示。个人成就来自角色自己的进度存档。</p><h3>整合包与服务器</h3><p>物品目录取自同版本 Forge 全物品注册表。配方与掉落分别读取配方管理器和战利品表。饰品说明结合游戏内物品提示、Curios 佩戴测试与服务器世界规则。</p>'+scope+'</div>');
    }
  });
  $('item-search').addEventListener('input',()=>{matchPage=1;showItemSearch();});
  $('item-search').addEventListener('keydown',e=>{
    if(e.isComposing)return;
    if(e.key==='Escape'&&e.target.value){e.preventDefault();clearItemSearch();}
    if(e.key==='Enter'&&!$('item-results').hidden){e.preventDefault();$('item-matches').querySelector('.hit-name')?.click();}
  });
  $('search').addEventListener('input',e=>{state.query=e.target.value;state.page=1;render();});
  $('group').addEventListener('change',e=>{state.group=e.target.value;state.page=1;render();});
  $('order').addEventListener('change',e=>{state.sort=e.target.value;state.page=1;render();});
  $('filters').addEventListener('change',e=>{
    if(e.target.id!=='more-facets')return;
    state.filter=e.target.value;state.page=1;render();permalink();
    $('more-facets')?.focus();
  });
  d.addEventListener('close',()=>{if(!d.open)permalink();});
  window.addEventListener('hashchange',()=>{
    clearItemSearch();
    const route=new URLSearchParams(location.hash.slice(1));
    reset();
    state.view=['wiki','tasks','journal'].includes(route.get('view'))?route.get('view'):'journal';
    state.book=knownBook(route.get('book'));
    state.name=route.get('player')||'linbelin';
    state.filter=route.get('filter')||'all';
    const food=route.get('food'),entry=route.get('entry');
    if(!food && !entry && d.open)d.close();
    refresh();
    if(food)foodDetail(food);
    else if(entry && state.view==='wiki')entryDetail(entry);
  });
  d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}});
  const deep=initial.get('food'),entry=initial.get('entry');refresh();
  if(deep)foodDetail(deep);else if(entry&&state.view==='wiki')entryDetail(entry);
})();
