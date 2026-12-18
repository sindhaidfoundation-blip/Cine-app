import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { SafeAreaView, ScrollView, View, Text, TextInput, Pressable, StyleSheet, Switch, ActivityIndicator, Alert, KeyboardAvoidingView, Platform, RefreshControl, Linking, StatusBar as RNStatusBar } from 'react-native';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

// Set EXPO_PUBLIC_API_URL in your build environment to the deployed backend URL.
const API_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/$/, '');
const languages = ['Auto choose','English','Urdu','Hindi','Arabic','Spanish','French','Turkish'];
const visualStyles = ['Auto style','Realistic','Cinematic','Documentary','Animation'];
const durations = ['Auto','30–60 sec','1–3 min','5–10 min'];
const musicModes = ['Background music','Full song with lyrics','Both'];
const songGenres = ['Pop','Cinematic','Qawwali','Nasheed','Hip-hop','Lo-fi','Rock','Folk','Classical'];

function Chip({ label, active, onPress }) {
  return <Pressable onPress={onPress} style={[s.chip, active && s.chipActive]}><Text style={[s.chipText, active && s.chipTextActive]}>{label}</Text></Pressable>;
}
function Section({ title, subtitle, children }) {
  return <View style={s.section}><Text style={s.sectionTitle}>{title}</Text>{subtitle ? <Text style={s.muted}>{subtitle}</Text> : null}<View style={{marginTop:12}}>{children}</View></View>;
}
function PrimaryButton({ title, onPress, loading, disabled }) {
  return <Pressable onPress={onPress} disabled={loading || disabled} style={[s.primary,(loading || disabled)&&{opacity:.55}]}><LinearGradient colors={['#8B5CF6','#5B5CE2']} style={s.primaryInner}>{loading ? <ActivityIndicator color="#fff"/> : <><Ionicons name="sparkles" size={18} color="#fff"/><Text style={s.primaryText}>{title}</Text></>}</LinearGradient></Pressable>;
}
function StatusPill({ status }) {
  const label = (status || 'unknown').replaceAll('_',' ');
  return <View style={s.statusPill}><View style={[s.statusDot, {backgroundColor: status==='published'?'#4ADE80':status==='integration_error'||status==='publish_error'?'#F87171':'#A78BFA'}]}/><Text style={s.statusText}>{label}</Text></View>;
}

export default function App() {
  const [topic,setTopic]=useState('');
  const [videoType,setVideoType]=useState('animated');
  const [language,setLanguage]=useState('Auto choose');
  const [visual,setVisual]=useState('Auto style');
  const [duration,setDuration]=useState('Auto');
  const [music,setMusic]=useState('Both');
  const [captions,setCaptions]=useState(true);
  const [facebook,setFacebook]=useState(false);
  const [autoPost,setAutoPost]=useState(false);
  const [approval,setApproval]=useState(true);
  const [loading,setLoading]=useState(false);
  const [refreshing,setRefreshing]=useState(false);
  const [projects,setProjects]=useState([]);
  const [tab,setTab]=useState('Create');
  const [apiError,setApiError]=useState('');
  const [chatInput,setChatInput]=useState('');
  const [chatMessages,setChatMessages]=useState([]);
  const [chatProvider,setChatProvider]=useState('gemini');
  const [chatMode,setChatMode]=useState('general');
  const [chatBusy,setChatBusy]=useState(false);
  const [researchBusy,setResearchBusy]=useState(false);
  const [songPrompt,setSongPrompt]=useState('');
  const [songLyrics,setSongLyrics]=useState('');
  const [songGenre,setSongGenre]=useState('Pop');
  const [songLanguage,setSongLanguage]=useState('Urdu');
  const [songGender,setSongGender]=useState('female');
  const [songInstrumental,setSongInstrumental]=useState(false);
  const [songBusy,setSongBusy]=useState(false);
  const [songTask,setSongTask]=useState(null);

  const config=useMemo(()=>({topic:topic.trim(),language,visualStyle:visual,duration,musicMode:music,generateCaptions:captions,publishToFacebook:facebook,autoPost,requireApproval:approval}),[topic,language,visual,duration,music,captions,facebook,autoPost,approval]);

  const loadProjects=useCallback(async()=>{
    if(!API_URL){setApiError('Backend URL configure nahi hai. Deployment ke baad EXPO_PUBLIC_API_URL set karein.');return;}
    try{
      const r=await fetch(API_URL+'/api/projects');
      const data=await r.json();
      if(!r.ok) throw new Error(data.error||'Projects load nahi huay.');
      setProjects(Array.isArray(data)?data:[]);
      setApiError('');
    }catch(e){setApiError(e.message||'Backend se connection nahi ho saka.');}
  },[]);

  useEffect(()=>{if(tab==='Projects')loadProjects();},[tab,loadProjects]);

  async function createProject(){
    if(topic.trim().length<3){Alert.alert('Topic required','Kam az kam 3 characters ka topic likhein.');return;}
    if(videoType==='real'){
      Alert.alert('Real AI video needs a GPU','Free on-device animated videos are available through Termux. Photorealistic text-to-video needs a compatible online GPU service; your current free Cloudflare Worker does not provide one, so this option is not enabled and will not charge you.');
      return;
    }
    setLoading(true);
    try{
      const r=await fetch('http://127.0.0.1:8091/api/render',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({topic:topic.trim(),language,visualStyle:visual})});
      const data=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(data.error||'Local renderer failed.');
      setTopic('');
      Alert.alert('Animated video ready','15-second MP4 created on this phone. '+(data.narration?'English narration included.':'Install espeak-ng in Termux for narration.'),[
        {text:'Open MP4',onPress:()=>Linking.openURL(data.videoUrl)},
        {text:'Later',style:'cancel'}
      ]);
    }catch(e){
      Alert.alert('Free renderer not running','Termux mein renderer start karein.\n\ncd ~/Cine-app/termux-renderer\nnode server.mjs\n\nDetails: '+(e.message||'Connection failed.'));
    }finally{setLoading(false);}
  }

  async function generateSong(){
    if(songBusy)return;
    if(!API_URL){Alert.alert('Backend required','Song generation needs the secure online backend.');return;}
    if(songPrompt.trim().length<3&&!songLyrics.trim()){Alert.alert('Add a song idea','Enter a prompt or paste your lyrics.');return;}
    Alert.alert('Confirm AI song generation','MusicGPT may use your free trial allowance first. After free credits are used, its API may charge per song (pricing depends on vocal mode and account plan). No request will be sent until you confirm.',[
      {text:'Cancel',style:'cancel'},
      {text:'I agree — generate',onPress:submitSongRequest}
    ]);
  }

  async function submitSongRequest(){
    setSongBusy(true);setSongTask(null);
    try{
      const r=await fetch(API_URL+'/api/music/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:songPrompt.trim(),lyrics:songLyrics.trim(),music_style:songGenre,language:songLanguage,gender:songGender,make_instrumental:songInstrumental})});
      const data=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(data.error||'Song generation could not be started.');
      setSongTask(data.task_id||data.taskId||'Submitted');
      Alert.alert('Song request submitted','MusicGPT accepted the request. Check your MusicGPT dashboard for task progress and the finished audio.');
    }catch(e){Alert.alert('Song generation unavailable',e.message);}
    finally{setSongBusy(false);}
  }

  async function projectAction(id, action){
    if(!API_URL)return;
    try{
      const r=await fetch(API_URL+'/api/projects/'+id+'/'+action,{method:'POST',headers:{'Content-Type':'application/json'}});
      const data=await r.json();
      if(!r.ok)throw new Error(data.error||'Action complete nahi hui.');
      await loadProjects();
      Alert.alert('Updated',action==='approve'?'Video approval save ho gayi. Ab publish button use karein.':'Facebook publishing request complete ho gayi.');
    }catch(e){Alert.alert('Action failed',e.message);}
  }

  
const onRefresh=async()=>{setRefreshing(true);await loadProjects();setRefreshing(false);};
  async function sendChat(){
    const prompt=chatInput.trim();if(!prompt||chatBusy)return;
    if(!API_URL){Alert.alert('Backend required','Settings mein backend URL configure karein.');return;}
    const next=[...chatMessages,{role:'user',content:prompt}];setChatMessages(next);setChatInput('');setChatBusy(true);
    try{const r=await fetch(API_URL+'/api/ai/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({provider:chatProvider,mode:chatMode,messages:next.slice(-20)})});const data=await r.json();if(!r.ok)throw new Error(data.error||'AI response nahi mila.');setChatMessages(old=>[...old,{role:'assistant',content:data.text||'(Empty response)',provider:data.provider,model:data.model}]);}
    catch(e){setChatMessages(old=>[...old,{role:'assistant',content:'Error: '+e.message}]);}finally{setChatBusy(false);}
  }
  async function runResearch(){
    const query=chatInput.trim();if(!query||researchBusy)return;
    if(!API_URL){Alert.alert('Backend required','Settings mein backend URL configure karein.');return;}
    setResearchBusy(true);setChatMessages(old=>[...old,{role:'user',content:'Research: '+query}]);setChatInput('');
    try{const r=await fetch(API_URL+'/api/ai/research',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query})});const data=await r.json();if(!r.ok)throw new Error(data.error||'Research failed.');const answer=[data.answer,...(data.results||[]).map(x=>x.title+'\\n'+x.url+'\\n'+x.content)].filter(Boolean).join('\\n\\n');setChatMessages(old=>[...old,{role:'assistant',content:answer||'No results found.'}]);}
    catch(e){setChatMessages(old=>[...old,{role:'assistant',content:'Research error: '+e.message}]);}finally{setResearchBusy(false);}
  }

  return <SafeAreaView style={s.safe}><ExpoStatusBar style="light"/><KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}>
    <View style={s.header}><View style={s.brandMark}><Ionicons name="videocam" size={21} color="#fff"/></View><View style={{flex:1}}><Text style={s.brand}>SUPER AI AGENT</Text><Text style={s.tagline}>AI VIDEO CREATION STUDIO</Text></View><View style={s.avatar}><Ionicons name="person" color="#C4B5FD" size={18}/></View></View>
    <View style={s.tabs}>{['Chat','Create','Projects','Settings'].map(t=><Pressable key={t} onPress={()=>setTab(t)} style={[s.tab,tab===t&&s.tabOn]}><Text style={[s.tabText,tab===t&&s.tabTextOn]}>{t}</Text></Pressable>)}</View>
    {tab==='Chat'?<View style={{flex:1,padding:16}}>
      <Text style={s.pageTitle}>AI Assistant</Text><Text style={s.muted}>Gemini free-tier, OpenAI, Claude ya local AI. Gemini key backend par secure rehti hai.</Text>
      <View style={[s.chips,{marginTop:14}]}>{[{id:'gemini',label:'Gemini (Free)'},{id:'ollama',label:'Local AI'},{id:'openai',label:'OpenAI'},{id:'anthropic',label:'Claude'}].map(x=><Chip key={x.id} label={x.label} active={chatProvider===x.id} onPress={()=>setChatProvider(x.id)}/>)}</View>
      <View style={[s.chips,{marginTop:9}]}>{[{id:'general',label:'Chat'},{id:'writing',label:'Writing'},{id:'coding',label:'Coding'},{id:'research',label:'Research mode'}].map(x=><Chip key={x.id} label={x.label} active={chatMode===x.id} onPress={()=>setChatMode(x.id)}/>)}</View>
      <ScrollView style={{flex:1,marginTop:14}} contentContainerStyle={{paddingBottom:14}}>
        {chatMessages.length===0?<View style={s.empty}><Ionicons name="sparkles" size={40} color="#A78BFA"/><Text style={s.emptyTitle}>What can I help with?</Text><Text style={s.muted}>Urdu, Hindi ya English mein sawal karein.</Text></View>:chatMessages.map((m,i)=><View key={i} style={[s.chatBubble,m.role==='user'?s.userBubble:s.assistantBubble]}><Text style={s.chatRole}>{m.role==='user'?'YOU':'SUPER AI AGENT'}</Text><Text style={s.chatText}>{m.content}</Text>{m.model?<Text style={s.chatMeta}>{m.provider} · {m.model}</Text>:null}</View>)}
        {chatBusy||researchBusy?<View style={s.chatBubble}><ActivityIndicator color="#C4B5FD"/><Text style={s.muted}>AI is thinking…</Text></View>:null}
      </ScrollView>
      <TextInput value={chatInput} onChangeText={setChatInput} placeholder="Message Super AI Agent..." placeholderTextColor="#74788A" multiline style={[s.topicInput,{minHeight:58,maxHeight:110}]}/>
      <View style={{flexDirection:'row',gap:8,marginTop:9}}>
        <Pressable onPress={sendChat} disabled={chatBusy||!chatInput.trim()} style={[s.chatSend,{flex:1,opacity:(chatBusy||!chatInput.trim())?0.55:1}]}><Ionicons name="send" color="#fff" size={16}/><Text style={s.actionText}>Send</Text></Pressable>
        <Pressable onPress={runResearch} disabled={researchBusy||!chatInput.trim()} style={[s.chatResearch,{opacity:(researchBusy||!chatInput.trim())?0.55:1}]}><Ionicons name="globe-outline" color="#D9CCFF" size={17}/><Text style={s.secondaryText}>Research</Text></Pressable>
      </View>
      <Pressable onPress={()=>setChatMessages([])} style={{alignSelf:'center',padding:10}}><Text style={s.link}>Clear conversation</Text></Pressable>
    </View>:tab==='Create'?<ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <LinearGradient colors={['#241B49','#11182B','#10131D']} style={s.hero}><View style={s.heroPill}><Ionicons name="sparkles" color="#C4B5FD" size={13}/><Text style={s.heroPillText}>AI VIDEO + MUSIC STUDIO</Text></View><Text style={s.heroTitle}>One topic.{ '\n' }A whole production.</Text><Text style={s.heroSub}>Describe your idea. Super AI Agent plans the video, soundtrack, lyrics and captions.</Text><View style={s.heroOrb}/></LinearGradient>
      <Section title="Video type" subtitle="Choose free animated motion graphics or real AI footage."><View style={s.chips}><Chip label="Free animated MP4" active={videoType==='animated'} onPress={()=>setVideoType('animated')}/><Chip label="Real AI video" active={videoType==='real'} onPress={()=>setVideoType('real')}/></View><Text style={s.hint}>{videoType==='animated'?'Runs locally on this Android phone using Termux + FFmpeg.':'Requires a compatible GPU service; not available on the current free backend.'}</Text></Section>
      <Section title="AI Song Studio" subtitle="Create a full vocal song from a prompt or your own lyrics. API access is optional and costs are never triggered until you tap Generate.">
        <Text style={s.settingTitle}>Song idea / prompt</Text>
        <TextInput value={songPrompt} onChangeText={setSongPrompt} placeholder="e.g. An emotional Urdu song about hope and home..." placeholderTextColor="#74788A" multiline style={s.topicInput}/>
        <Text style={[s.settingTitle,{marginTop:14}]}>Your own lyrics (optional)</Text>
        <TextInput value={songLyrics} onChangeText={setSongLyrics} placeholder="Paste your lyrics here, or leave blank for AI-written lyrics." placeholderTextColor="#74788A" multiline style={[s.topicInput,{minHeight:90}]}/>
        <Text style={[s.settingTitle,{marginTop:14}]}>Genre</Text><View style={s.chips}>{songGenres.map(x=><Chip key={x} label={x} active={songGenre===x} onPress={()=>setSongGenre(x)}/>)}</View>
        <Text style={[s.settingTitle,{marginTop:14}]}>Language</Text><View style={s.chips}>{['Urdu','Hindi','English','Arabic'].map(x=><Chip key={x} label={x} active={songLanguage===x} onPress={()=>setSongLanguage(x)}/>)}</View>
        <Text style={[s.settingTitle,{marginTop:14}]}>Vocal style</Text><View style={s.chips}><Chip label="Female" active={songGender==='female'} onPress={()=>setSongGender('female')}/><Chip label="Male" active={songGender==='male'} onPress={()=>setSongGender('male')}/></View>
        <View style={s.settingRow}><View style={{flex:1}}><Text style={s.settingTitle}>Instrumental only</Text><Text style={s.settingDesc}>Turn off for vocals and lyrics.</Text></View><Switch value={songInstrumental} onValueChange={setSongInstrumental} trackColor={{true:'#7C3AED',false:'#383B49'}} thumbColor="#fff"/></View>
        <PrimaryButton title="Generate AI song" onPress={generateSong} loading={songBusy} disabled={songPrompt.trim().length<3&&!songLyrics.trim()}/>
        {songTask?<View style={s.infoCard}><Text style={s.settingTitle}>Song generation submitted</Text><Text style={s.settingDesc}>Task ID: {songTask}</Text><Text style={s.settingDesc}>MusicGPT is processing your request. Open your MusicGPT API dashboard to check the task and download the generated MP3 when ready.</Text></View>:null}
        <Text style={s.footerNote}>Music generation requires a MusicGPT API key on the secure backend. New-account free song allowance and subsequent per-song pricing are controlled by MusicGPT. No paid generation is started unless you configure the key and tap this button.</Text>
      </Section>
      <Section title="What should we create?" subtitle="Start with just one topic or idea."><TextInput value={topic} onChangeText={setTopic} placeholder="e.g. The lost city beneath the ocean..." placeholderTextColor="#74788A" multiline style={s.topicInput}/><Text style={s.hint}>Be as brief or detailed as you like.</Text></Section>
      <Section title="Language" subtitle="Auto choose lets AI match the topic."><View style={s.chips}>{languages.map(x=><Chip key={x} label={x} active={language===x} onPress={()=>setLanguage(x)}/>)}</View></Section>
      <Section title="Visual direction"><View style={s.chips}>{visualStyles.map(x=><Chip key={x} label={x} active={visual===x} onPress={()=>setVisual(x)}/>)}</View></Section>
      <Section title="Video duration"><View style={s.chips}>{durations.map(x=><Chip key={x} label={x} active={duration===x} onPress={()=>setDuration(x)}/>)}</View></Section>
      <Section title="Music & vocals"><View style={s.chips}>{musicModes.map(x=><Chip key={x} label={x} active={music===x} onPress={()=>setMusic(x)}/>)}</View></Section>
      <Section title="Captions & publishing" subtitle="Choose how your Facebook Page posts are handled.">
        <View style={s.settingRow}><View style={s.settingIcon}><Ionicons name="text" color="#C4B5FD" size={18}/></View><View style={{flex:1}}><Text style={s.settingTitle}>Auto captions</Text><Text style={s.settingDesc}>Generate captions and post text</Text></View><Switch value={captions} onValueChange={setCaptions} trackColor={{true:'#7C3AED',false:'#383B49'}} thumbColor="#fff"/></View>
        <View style={s.settingRow}><View style={s.settingIcon}><Ionicons name="logo-facebook" color="#93C5FD" size={18}/></View><View style={{flex:1}}><Text style={s.settingTitle}>Facebook publishing</Text><Text style={s.settingDesc}>Publish to your connected Facebook Page</Text></View><Switch value={facebook} onValueChange={setFacebook} trackColor={{true:'#7C3AED',false:'#383B49'}} thumbColor="#fff"/></View>
        {facebook?<><View style={s.settingRow}><View style={{flex:1}}><Text style={s.settingTitle}>Automatic publishing</Text><Text style={s.settingDesc}>Publish when the video is ready</Text></View><Switch value={autoPost} onValueChange={v=>{setAutoPost(v);setApproval(!v);}} trackColor={{true:'#7C3AED',false:'#383B49'}} thumbColor="#fff"/></View><View style={s.settingRow}><View style={{flex:1}}><Text style={s.settingTitle}>Approval before posting</Text><Text style={s.settingDesc}>Review the finished video first</Text></View><Switch value={approval} onValueChange={v=>{setApproval(v);setAutoPost(!v);}} trackColor={{true:'#7C3AED',false:'#383B49'}} thumbColor="#fff"/></View></>:null}
      </Section>
      <PrimaryButton title="Create my video" onPress={createProject} loading={loading} disabled={topic.trim().length<3}/>
      <Text style={s.footerNote}>Free animated MP4 rendering runs on this phone through Termux. Keep the Termux renderer running on port 8091. Real AI footage requires an online GPU service and is not included in the free setup.</Text>
    </ScrollView>:tab==='Projects'?<ScrollView contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#C4B5FD"/>}>
      <View style={s.projectHeading}><View><Text style={s.pageTitle}>Your projects</Text><Text style={s.muted}>Pull down to refresh project status.</Text></View><Pressable onPress={loadProjects} style={s.refreshBtn}><Ionicons name="refresh" size={18} color="#D9CCFF"/></Pressable></View>
      {apiError?<View style={s.warning}><Ionicons name="cloud-offline-outline" size={18} color="#FBBF24"/><Text style={s.warningText}>{apiError}</Text></View>:null}
      {projects.length===0?<View style={s.empty}><Ionicons name="film-outline" size={42} color="#77738F"/><Text style={s.emptyTitle}>No projects yet</Text><Text style={s.muted}>Create your first video to see it here.</Text><Pressable onPress={()=>setTab('Create')}><Text style={s.link}>Start creating →</Text></Pressable></View>:projects.map(p=><View key={p.id} style={s.projectCard}><View style={s.projectTop}><Text style={s.projectTitle} numberOfLines={2}>{p.title||p.topic}</Text><StatusPill status={p.status}/></View><Text style={s.settingDesc}>{p.visualStyle} · {p.duration} · {p.musicMode}</Text>{p.error?<Text style={s.errorText}>{p.error}</Text>:null}{p.script?.logline?<Text style={s.scriptText}>{p.script.logline}</Text>:null}{p.script?.narration?<Text style={s.scriptText}>Narration: {p.script.narration}</Text>:null}{Array.isArray(p.script?.scenes)?p.script.scenes.map((scene,i)=><View key={i} style={s.sceneBox}><Text style={s.sceneTitle}>Scene {scene.scene||i+1}</Text><Text style={s.sceneText}>{scene.visual}</Text>{scene.narration?<Text style={s.sceneText}>{scene.narration}</Text>:null}</View>):null}{p.videoUrl?<Pressable onPress={()=>Linking.openURL(p.videoUrl)} style={s.secondaryBtn}><Ionicons name="play-circle-outline" color="#C4B5FD" size={17}/><Text style={s.secondaryText}>Open generated video</Text></Pressable>:null}{p.musicUrl?<Pressable onPress={()=>Linking.openURL(p.musicUrl)} style={s.secondaryBtn}><Ionicons name="musical-notes-outline" color="#C4B5FD" size={17}/><Text style={s.secondaryText}>Listen to original soundtrack / song</Text></Pressable>:null}{p.captionsUrl?<Pressable onPress={()=>Linking.openURL(p.captionsUrl)} style={s.secondaryBtn}><Ionicons name="document-text-outline" color="#C4B5FD" size={17}/><Text style={s.secondaryText}>Open captions</Text></Pressable>:null}{p.publishToFacebook&&p.videoUrl&&p.requireApproval&&!p.approvedAt?<Pressable onPress={()=>projectAction(p.id,'approve')} style={s.actionBtn}><Text style={s.actionText}>Approve video</Text></Pressable>:null}{p.publishToFacebook&&p.videoUrl&&p.status!=='published'?<Pressable onPress={()=>projectAction(p.id,'publish')} style={s.actionBtn}><Text style={s.actionText}>Publish to Facebook</Text></Pressable>:null}</View>)}
    </ScrollView>:<ScrollView contentContainerStyle={s.content}><Text style={s.pageTitle}>Studio settings</Text><View style={s.infoCard}><Ionicons name="cloud-outline" size={24} color="#C4B5FD"/><Text style={s.settingTitle}>Backend connection</Text><Text style={s.settingDesc}>{API_URL||'Not configured'}</Text><Text style={s.settingDesc}>Set EXPO_PUBLIC_API_URL in your Expo build environment to your deployed backend address.</Text></View><View style={s.infoCard}><Ionicons name="logo-facebook" size={24} color="#93C5FD"/><Text style={s.settingTitle}>Facebook Page connection</Text><Text style={s.settingDesc}>Configure Meta OAuth, Page permissions, Page ID and Page access token securely on the backend. Never place tokens in this app.</Text></View><View style={s.infoCard}><Ionicons name="shield-checkmark-outline" size={24} color="#86EFAC"/><Text style={s.settingTitle}>Privacy & approval</Text><Text style={s.settingDesc}>Approval is selected by default. Auto-publishing is available only when explicitly enabled and server credentials are configured.</Text></View><View style={s.infoCard}><Ionicons name="logo-github" size={24} color="#C4B5FD"/><Text style={s.settingTitle}>Source code</Text><Pressable onPress={()=>Linking.openURL('https://github.com/sindhaidfoundation-blip/Cine-app')}><Text style={s.link}>Open Cine-app on GitHub ↗</Text></Pressable></View></ScrollView>}
  </KeyboardAvoidingView></SafeAreaView>;
}

const s=StyleSheet.create({
 safe:{flex:1,backgroundColor:'#090B12',paddingTop:Platform.OS==='android'?(RNStatusBar.currentHeight||0):0},chatBubble:{padding:13,borderRadius:15,marginBottom:10,maxWidth:'94%'},userBubble:{alignSelf:'flex-end',backgroundColor:'#39265F'},assistantBubble:{alignSelf:'flex-start',backgroundColor:'#171A27',borderWidth:1,borderColor:'#292D40'},chatRole:{fontSize:9,fontWeight:'900',letterSpacing:1,color:'#C4B5FD',marginBottom:6},chatText:{color:'#F0EFF8',fontSize:13,lineHeight:20},chatMeta:{color:'#898B9E',fontSize:9,marginTop:8},chatSend:{backgroundColor:'#7047D7',minHeight:44,borderRadius:12,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7},chatResearch:{backgroundColor:'#29213F',minHeight:44,borderRadius:12,paddingHorizontal:12,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7},header:{height:66,paddingHorizontal:20,flexDirection:'row',alignItems:'center',gap:12,borderBottomWidth:1,borderBottomColor:'#202231'},brandMark:{width:38,height:38,borderRadius:13,backgroundColor:'#7047D7',alignItems:'center',justifyContent:'center'},brand:{color:'#F7F5FF',fontSize:15,fontWeight:'900',letterSpacing:2},tagline:{color:'#85839A',fontSize:9,letterSpacing:1.7,marginTop:2},avatar:{width:34,height:34,borderRadius:17,backgroundColor:'#242039',alignItems:'center',justifyContent:'center'},tabs:{flexDirection:'row',paddingHorizontal:20,paddingTop:10,gap:8},tab:{paddingVertical:9,paddingHorizontal:15,borderRadius:20},tabOn:{backgroundColor:'#29213F'},tabText:{color:'#89899B',fontSize:13,fontWeight:'600'},tabTextOn:{color:'#D9CCFF'},content:{padding:20,paddingBottom:44},hero:{borderRadius:24,padding:22,overflow:'hidden',minHeight:220,justifyContent:'center',marginBottom:26},heroPill:{alignSelf:'flex-start',flexDirection:'row',alignItems:'center',gap:6,backgroundColor:'#FFFFFF15',paddingHorizontal:10,paddingVertical:6,borderRadius:20},heroPillText:{fontSize:9,color:'#D7CBFF',fontWeight:'800',letterSpacing:1},heroTitle:{fontSize:31,lineHeight:37,fontWeight:'900',color:'#fff',marginTop:16},heroSub:{fontSize:13,lineHeight:20,color:'#C2BED7',marginTop:8,maxWidth:270},heroOrb:{position:'absolute',right:-26,bottom:-44,width:145,height:145,borderRadius:73,backgroundColor:'#8B5CF633'},section:{marginBottom:26},sectionTitle:{fontSize:17,fontWeight:'800',color:'#F2F0FA'},muted:{color:'#9292A5',fontSize:12,lineHeight:18,marginTop:5},topicInput:{marginTop:13,minHeight:108,backgroundColor:'#151824',borderColor:'#303247',borderWidth:1,borderRadius:16,padding:15,color:'#fff',fontSize:14,textAlignVertical:'top'},hint:{color:'#74788A',fontSize:11,marginTop:7},chips:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:2},chip:{paddingHorizontal:13,paddingVertical:10,borderRadius:22,borderWidth:1,borderColor:'#303247',backgroundColor:'#131722',minHeight:40,justifyContent:'center'},chipActive:{backgroundColor:'#33245B',borderColor:'#8B5CF6'},chipText:{fontSize:12,color:'#A7A7B8',fontWeight:'600'},chipTextActive:{color:'#E5D9FF'},settingRow:{flexDirection:'row',alignItems:'center',paddingVertical:13,borderBottomWidth:1,borderBottomColor:'#242735',gap:12},settingIcon:{width:36,height:36,borderRadius:12,backgroundColor:'#29213F',alignItems:'center',justifyContent:'center'},settingTitle:{color:'#F0EFF8',fontSize:13,fontWeight:'700'},settingDesc:{color:'#898B9E',fontSize:11,lineHeight:16,marginTop:3},primary:{borderRadius:16,overflow:'hidden',marginTop:4,minHeight:54},primaryInner:{minHeight:54,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:9},primaryText:{color:'#fff',fontWeight:'800',fontSize:15},footerNote:{fontSize:10,lineHeight:16,color:'#737588',textAlign:'center',marginTop:14},pageTitle:{fontSize:27,fontWeight:'900',color:'#fff'},projectHeading:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},refreshBtn:{width:42,height:42,borderRadius:14,backgroundColor:'#29213F',alignItems:'center',justifyContent:'center'},empty:{marginTop:80,alignItems:'center',gap:10},emptyTitle:{fontSize:17,color:'#F2F0FA',fontWeight:'800'},link:{color:'#C4B5FD',fontSize:13,fontWeight:'700',marginTop:8},projectCard:{padding:16,backgroundColor:'#171A27',borderRadius:16,marginTop:14,borderWidth:1,borderColor:'#272A3A'},projectTop:{gap:10},projectTitle:{color:'#F0EFF8',fontSize:15,fontWeight:'800',flex:1},statusPill:{alignSelf:'flex-start',flexDirection:'row',alignItems:'center',gap:6,backgroundColor:'#29213F',paddingHorizontal:10,paddingVertical:6,borderRadius:20,marginTop:8},statusDot:{width:7,height:7,borderRadius:4},statusText:{fontSize:10,color:'#D9CCFF',textTransform:'capitalize'},secondaryBtn:{flexDirection:'row',alignItems:'center',gap:8,marginTop:12,paddingVertical:8},secondaryText:{color:'#C4B5FD',fontSize:12,fontWeight:'700'},actionBtn:{marginTop:12,backgroundColor:'#49318A',padding:12,borderRadius:12,alignItems:'center'},actionText:{color:'#fff',fontSize:12,fontWeight:'800'},warning:{marginTop:18,backgroundColor:'#382C16',padding:12,borderRadius:12,flexDirection:'row',gap:8},warningText:{color:'#FDE68A',fontSize:11,flex:1,lineHeight:17},errorText:{color:'#FCA5A5',fontSize:11,marginTop:8},scriptText:{color:'#D8D6E5',fontSize:12,lineHeight:18,marginTop:10},sceneBox:{marginTop:8,padding:10,backgroundColor:'#202335',borderRadius:10},sceneTitle:{color:'#C4B5FD',fontSize:11,fontWeight:'800'},sceneText:{color:'#B8B9C8',fontSize:11,lineHeight:16,marginTop:4},infoCard:{padding:18,backgroundColor:'#171A27',borderRadius:18,marginTop:14,gap:9}
});