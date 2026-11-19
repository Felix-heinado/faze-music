<template>
  <div class="workbench">
    <header class="workbench-header"><div><small>YOUR MUSIC, YOUR WAY</small><h1>音乐工作台<span>.</span></h1><p>把正在听的、想再听的，都放在手边。</p></div><div class="backup-actions"><button @click="exportBackup">导出备份 ↓</button><button @click="$refs.importFile.click()">导入备份 ↑</button><input ref="importFile" type="file" accept="application/json,.json" hidden @change="importBackup" /></div></header>
    <router-link class="notes-entry" to="/notes">原评选集 <span>你的听感，逐首收藏</span> ↗</router-link>
    <div class="workbench-layout">
      <aside><button :class="{ active: tab === 'queue' }" @click="tab = 'queue'">播放队列 <span>{{ player.list.length + player.playNextList.length }}</span></button><button :class="{ active: tab === 'history' }" @click="tab = 'history'">最近播放 <span>{{ library.history.length }}</span></button><div class="local-heading">本地歌单 <button aria-label="新建本地歌单" @click="creating = !creating">＋</button></div><form v-if="creating" @submit.prevent="createPlaylist"><input v-model.trim="newName" aria-label="新歌单名称" placeholder="歌单名称" maxlength="80" /><button type="submit">创建</button></form><button v-for="playlist in library.playlists" :key="playlist.id" :class="{ active: tab === playlist.id }" @click="tab = playlist.id">{{ playlist.name }} <span>{{ playlist.tracks.length }}</span></button><p class="local-note">本地歌单与播放记录保存在此浏览器。导出备份可迁移到其他设备。</p></aside>
      <section class="workbench-content">
        <div class="workbench-title"><div><h2>{{ title }}</h2><p>{{ tab === 'queue' ? '拖拽或点击箭头排序，下一首按新顺序播放。' : tab === 'history' ? '记录实际播放过的歌曲，最多保留 200 首。' : '不需要登录，收藏属于自己的播放顺序。' }}</p></div><button v-if="tab === 'queue' && queueTracks.length" @click="saveQueue">保存为歌单</button><button v-if="tab === 'history' && library.history.length" @click="clearHistory">清空记录</button><button v-if="selectedPlaylist" @click="removePlaylist">删除歌单</button></div>
        <div class="workbench-search"><svg-icon icon-class="search" /><input v-model.trim="query" aria-label="搜索工作台歌曲" placeholder="搜索歌名、歌手或专辑" /><span>{{ visibleTracks.length }} 首</span></div>
        <div v-if="selectedPlaylist" class="playlist-actions"><button :disabled="!selectedPlaylist.tracks.length" @click="playLocal">播放歌单</button><button :disabled="!player.currentTrack.name" @click="addCurrent">＋ 添加当前歌曲</button></div>
        <p v-if="message" class="workbench-message" role="status">{{ message }}</p>
        <div v-if="loading" class="workbench-empty">正在整理曲目信息…</div>
        <div v-else-if="!visibleTracks.length" class="workbench-empty"><span>♫</span>{{ query ? '没有找到匹配的歌曲' : '这里还没有歌曲' }}<small>{{ selectedPlaylist ? '播放一首歌后，点击“添加当前歌曲”。' : '去发现页播放喜欢的歌曲，再回来看看。' }}</small><router-link to="/explore">去发现音乐 ↗</router-link></div>
        <div v-else class="workbench-rows">
          <div v-for="(entry,index) in visibleTracks" :key="entry.key" class="workbench-row" :class="{ current: player.currentTrackID === entry.track.id }" :draggable="canMove" :data-track-id="entry.track.id" @dragstart="dragStart($event,entry)" @dragover.prevent @drop.prevent="drop(entry)" @dblclick="play(entry)">
            <span class="row-grip">{{ canMove ? '⠿' : String(index+1).padStart(2,'0') }}</span><button class="row-play" :aria-label="'播放 '+entry.track.name" @click="play(entry)"><img v-if="entry.track.al.picUrl" :src="entry.track.al.picUrl + '?param=100y100'" alt="" /><svg-icon icon-class="play" /></button><div class="row-info"><strong>{{ entry.track.name }}</strong><span>{{ entry.track.ar.map(a=>a.name).join(' / ') }} <i>· {{ entry.track.al.name }}</i></span></div><router-link class="row-detail" :to="'/song/'+entry.track.id" :aria-label="'查看 '+entry.track.name+' 的歌曲详情'" @dblclick.native.stop>↗</router-link><small class="row-group">{{ entry.group === 'priority' ? '插队' : '' }}</small><div v-if="canMove && entry.group !== 'current'" class="row-move"><button :aria-label="'上移 '+entry.track.name" :disabled="entry.position === 0" @click="move(entry,-1)">↑</button><button :aria-label="'下移 '+entry.track.name" :disabled="entry.position >= entry.total-1" @click="move(entry,1)">↓</button></div><button v-if="selectedPlaylist" class="row-remove" :aria-label="'移除 '+entry.track.name" @click="removeLocal(entry)">×</button>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
<script>
import { mapState } from 'vuex';
import { getTrackDetail } from '@/api/track';
import { readLibrary, writeLibrary, cleanTrack, validateLibrary, backupLibrary, downloadBlob, moveItem } from '@/utils/localLibrary';
const matches = (track, query) => [track.name, track.al.name, ...track.ar.map(a => a.name)].join(' ').toLocaleLowerCase().includes(query.toLocaleLowerCase());
export default {
  data: () => ({ tab: 'queue', query: '', library: readLibrary(), metadata: {}, loading: false, creating: false, newName: '', message: '', dragged: null }),
  computed: {
    ...mapState(['player']),
    queueSignature() { return `${this.player.current}:${this.player.reversed}:${this.player.list.join(',')}:${this.player.playNextList.join(',')}`; },
    upcomingIDs() { return this.player.reversed ? this.player.list.slice(0, this.player.current).reverse() : this.player.list.slice(this.player.current + 1); },
    queueTracks() { return [...this.player.playNextList, this.player.currentTrackID, ...this.upcomingIDs].filter(Boolean); },
    selectedPlaylist() { return this.library.playlists.find(p => p.id === this.tab); },
    title() { return this.tab === 'queue' ? '接下来，听什么' : this.tab === 'history' ? '最近播放' : this.selectedPlaylist?.name || '本地歌单'; },
    canMove() { return !this.query && (this.tab === 'queue' || !!this.selectedPlaylist); },
    entries() {
      const create = (ids, group) => ids.map((id, position) => ({ key: `${group}-${position}-${id}`, track: this.metadata[id] || (id === this.player.currentTrackID ? cleanTrack(this.player.currentTrack) : null), position, total: ids.length, group })).filter(e => e.track);
      if (this.tab === 'queue') return [...create([this.player.currentTrackID].filter(() => this.player.currentTrack.name), 'current'), ...create(this.player.playNextList, 'priority'), ...create(this.upcomingIDs, 'queue')];
      const tracks = this.tab === 'history' ? this.library.history.map(h => h.track) : this.selectedPlaylist?.tracks || [];
      return tracks.map((track, position) => ({ key: `${position}-${track.id}`, track, position, total: tracks.length, group: 'local' }));
    },
    visibleTracks() { return this.entries.filter(e => matches(e.track, this.query)); },
  },
  watch: { queueSignature() { this.loadQueue(); }, tab() { this.query = ''; this.message = ''; } },
  mounted() { this.refresh = () => { this.library = readLibrary(); }; window.addEventListener('faze-library-change', this.refresh); window.addEventListener('storage', this.refresh); this.loadQueue(); },
  beforeDestroy() { window.removeEventListener('faze-library-change', this.refresh); window.removeEventListener('storage', this.refresh); },
  methods: {
    persist() { try { writeLibrary(this.library); return true; } catch { this.message = '浏览器存储空间不足，请先导出备份。'; return false; } },
    async loadQueue() {
      const generation = this.generation = (this.generation || 0) + 1;
      const ids = [...new Set(this.queueTracks)].filter(id => !this.metadata[id]);
      if (!ids.length) { this.loading = false; return; }
      this.loading = true;
      try { for (let i=0;i<ids.length;i+=300) { const data = await getTrackDetail(ids.slice(i,i+300).join(',')); if(generation!==this.generation)return; data.songs.forEach(track => { const cleaned=cleanTrack(track); if(cleaned)this.$set(this.metadata,track.id,cleaned); }); } }
      catch { this.message = '部分曲目信息暂时无法读取，请稍后重试。'; }
      finally { if(generation===this.generation)this.loading=false; }
    },
    createPlaylist() { if(!this.newName)return; if(this.library.playlists.length>=100){this.message='本地歌单最多支持 100 个';return;} const id=`local-${Date.now()}-${Math.random().toString(36).slice(2,7)}`; this.library.playlists.push({id,name:this.newName,tracks:[]}); this.persist(); this.tab=id; this.newName=''; this.creating=false; },
    addCurrent() { const track=cleanTrack(this.player.currentTrack); if(!track||!this.selectedPlaylist)return;if(this.selectedPlaylist.tracks.length>=2000){this.message='本地歌单最多支持 2000 首';return;} if(this.selectedPlaylist.tracks.some(t=>t.id===track.id)){this.message='这首歌已经在歌单里了';return;} this.selectedPlaylist.tracks.push(track);this.persist();this.message='已添加当前歌曲'; },
    saveQueue() { if(this.library.playlists.length>=100){this.message='本地歌单最多支持 100 个';return;} const tracks=this.entries.map(e=>e.track).slice(0,2000); const id=`local-${Date.now()}`;this.library.playlists.push({id,name:`我的队列 ${new Date().toLocaleDateString()}`,tracks});this.persist();this.tab=id; },
    removePlaylist() { if(!confirm(`删除本地歌单“${this.title}”？`))return;this.library.playlists=this.library.playlists.filter(p=>p.id!==this.tab);this.persist();this.tab='queue'; },
    clearHistory() { if(!confirm('清空本地最近播放记录？'))return;this.library.history=[];this.persist(); },
    removeLocal(entry) { this.selectedPlaylist.tracks.splice(entry.position,1);this.persist(); },
    playLocal() { if(this.selectedPlaylist.tracks.length)this.player.replacePlaylist(this.selectedPlaylist.tracks.map(t=>t.id),0,'local'); },
    play(entry) { if(entry.group==='current'){this.player.playOrPause();return;} if(this.tab==='queue'){this.player._replaceCurrentTrack(entry.track.id);if(entry.group==='queue')this.player.current=this.player.list.indexOf(entry.track.id);if(entry.group==='priority')this.player.removeTrackFromQueue(entry.position);}else{const ids=this.entries.map(e=>e.track.id);this.player.replacePlaylist(ids,0,'local',entry.track.id);} },
    reorder(entry,to) { if(entry.group==='current')return; if(this.selectedPlaylist){this.selectedPlaylist.tracks=moveItem(this.selectedPlaylist.tracks,entry.position,to);this.persist();}else this.player.reorderQueue(entry.position,to,entry.group==='priority'); },
    move(entry,delta) { this.reorder(entry,entry.position+delta); },
    dragStart(event,entry) { if(entry.group==='current'){event.preventDefault();return;}this.dragged=entry;event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',entry.key); },
    drop(entry) { if(this.dragged?.group===entry.group)this.reorder(this.dragged,entry.position);this.dragged=null; },
    exportBackup() { downloadBlob(new Blob([backupLibrary(this.library)],{type:'application/json'}),'Heina-Radio-备份.json');this.message='已导出本地歌单与播放记录'; },
    async importBackup(event) { const file=event.target.files[0];event.target.value='';if(!file)return;try{if(file.size>5*1024*1024)throw new Error('备份文件不能超过 5MB');const incoming=validateLibrary(JSON.parse(await file.text()));const existing=new Set(this.library.playlists.map(p=>p.id));const playlists=incoming.playlists.map((p,i)=>({...p,id:existing.has(p.id)?`import-${Date.now()}-${i}`:p.id}));if(playlists.length+this.library.playlists.length>100)throw new Error('本地歌单最多支持 100 个');const history=[...this.library.history,...incoming.history].sort((a,b)=>b.playedAt-a.playedAt).filter((item,index,all)=>all.findIndex(e=>e.track.id===item.track.id)===index).slice(0,200);this.library={history,playlists:[...this.library.playlists,...playlists]};this.persist();this.message=`已导入 ${playlists.length} 个歌单，原有内容已保留`;}catch(error){this.message=error instanceof SyntaxError?'文件不是有效的 JSON 备份':error.message;} },
  },
};
</script>
<style lang="scss" scoped>
.notes-entry { display:flex;align-items:center;gap:14px;color:var(--color-text);border-block:1px solid #8883;padding:14px 0;margin:0 0 28px;font-size:14px; }.notes-entry span { font-size:11px;opacity:.5;margin-right:auto; }
.workbench { padding-top: 48px; color: var(--color-text); } .workbench-header { display:flex;align-items:center;justify-content:space-between;gap:24px;padding-bottom:34px;border-bottom:1px solid #8882; } small { color:var(--color-secondary); } .workbench-header small { letter-spacing:3px;font-size:10px;color:var(--color-primary);font-weight:700; } h1 { font-size:clamp(30px,4vw,52px);letter-spacing:-2px;margin:13px 0; } h1 span { color:var(--color-primary); } p { color:var(--color-secondary);font-size:13px;line-height:1.7; } button { color:inherit;cursor:pointer; } .backup-actions { display:flex;gap:10px; } .backup-actions button,.workbench-title>button,.playlist-actions button { padding:11px 16px;background:var(--color-secondary-bg);border-radius:9px;font-size:12px;white-space:nowrap; } button:disabled { opacity:.3;cursor:default; }
.workbench-layout { display:grid;grid-template-columns:210px minmax(0,1fr);gap:40px;margin-top:30px; } aside>button { width:100%;display:flex;justify-content:space-between;text-align:left;gap:12px;padding:14px 15px;border-radius:10px;font-size:13px;margin-bottom:5px; } aside>button.active { background:var(--color-primary-bg);color:var(--color-primary);font-weight:700; } aside>button span { opacity:.5; } .local-heading { display:flex;justify-content:space-between;margin:30px 15px 15px;font-size:11px;color:var(--color-secondary); } .local-heading button { font-size:20px; } .local-note { font-size:11px;margin:30px 15px; } aside form { display:flex;gap:5px; } aside input { min-width:0;width:120px;background:var(--color-secondary-bg);border:0;padding:10px;color:inherit;border-radius:8px; }
.workbench-title { display:flex;justify-content:space-between;align-items:center;gap:15px; } h2 { font-size:25px;margin:8px 0; } .workbench-title p { font-size:11px; } .workbench-search { display:flex;align-items:center;gap:10px;padding:12px 15px;background:var(--color-secondary-bg);border-radius:10px;margin:20px 0; } .workbench-search .svg-icon { width:14px;height:14px;color:var(--color-secondary); } .workbench-search input { flex:1;min-width:0;border:0;background:none;color:inherit;outline:none;font-size:12px; } .workbench-search>span { font-size:11px;color:var(--color-secondary); } .playlist-actions { display:flex;gap:10px;margin-bottom:20px; } .playlist-actions button:first-child { background:var(--color-primary);color:white; }
.workbench-row { display:flex;align-items:center;gap:12px;padding:10px 8px;border-bottom:1px solid #8881;border-radius:8px; } .workbench-row:hover { background:var(--color-secondary-bg); } .workbench-row.current strong { color:var(--color-primary); } .row-grip { width:18px;font-size:14px;opacity:.4;cursor:grab; } .row-play { width:42px;height:42px;position:relative;flex-shrink:0;border-radius:6px;overflow:hidden;background:var(--color-secondary-bg); } .row-play img { width:100%;height:100%;object-fit:cover; } .row-play .svg-icon { position:absolute;inset:14px;width:14px;height:14px;color:white;filter:drop-shadow(0 1px 3px #000); } .row-info { display:flex;flex-direction:column;flex:1;min-width:0;gap:6px; } .row-info strong,.row-info span { white-space:nowrap;text-overflow:ellipsis;overflow:hidden; } .row-info strong { font-size:13px;font-weight:600; } .row-info span { font-size:11px;opacity:.5; } .row-info i { font-style:normal; } .row-move { display:flex;gap:4px; } .row-move button,.row-remove { padding:8px;border-radius:6px;background:var(--color-secondary-bg);font-size:13px; } .row-group { font-size:10px; }.row-detail { padding:8px;font-size:15px;opacity:.55; }
.workbench-empty { padding:60px 10px;display:flex;flex-direction:column;align-items:center;gap:18px;color:var(--color-secondary);font-size:15px; } .workbench-empty>span { font-size:40px;opacity:.4; } .workbench-empty small { font-size:11px;text-align:center; } .workbench-empty a { font-size:12px;color:var(--color-primary); } .workbench-message { background:var(--color-primary-bg);padding:12px;border-radius:8px;color:var(--color-primary);font-size:12px; }
@media(max-width:767px) { .workbench{padding-top:15px}.workbench-header{flex-direction:column;align-items:start;gap:8px}.workbench-layout{grid-template-columns:1fr;gap:15px}aside{display:flex;flex-wrap:wrap;gap:6px}aside>button{width:auto;margin:0;padding:10px;font-size:11px}aside .local-heading{margin:6px;align-items:center;gap:10px}.local-note{display:none}h2{font-size:21px}.row-info i{display:none}.row-move button{padding:8px}.row-grip{width:10px}.workbench-row{gap:9px}.row-group{display:none} }
</style>
