import React, { useMemo, useState } from 'react';
import { SafeAreaView, ScrollView, View, Text, TextInput, Pressable, StyleSheet, Switch, ActivityIndicator, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

const API_URL = ''; // Add your deployed API URL here, e.g. https://api.example.com
const languages = ['Auto choose', 'English', 'Urdu', 'Hindi', 'Arabic', 'Spanish', 'French', 'Turkish'];
const styles = ['Auto style', 'Realistic', 'Cinematic', 'Documentary', 'Animation'];
const durations = ['Auto', '30–60 sec', '1–3 min', '5–10 min'];
const modes = ['Background music', 'Full song with lyrics', 'Both'];

function Chip({ label, active, onPress }) {
  return <Pressable onPress={onPress} style={[s.chip, active && s.chipActive]}><Text style={[s.chipText, active && s.chipTextActive]}>{label}</Text></Pressable>;
}
function Section({ title, subtitle, children }) {
  return <View style={s.section}><Text style={s.sectionTitle}>{title}</Text>{subtitle ? <Text style={s.muted}>{subtitle}</Text> : null}<View style={{marginTop:12}}>{children}</View></View>;
}
function PrimaryButton({ title, onPress, loading }) {
  return <Pressable onPress={onPress} disabled={loading} style={({pressed})=>[s.primary, pressed && {opacity:.85}, loading && {opacity:.6}]}><LinearGradient colors={['#8B5CF6','#5B5CE2']} start={{x:0,y:0}} end={{x:1,y:1}} style={s.primaryInner}>{loading ? <ActivityIndicator color="#fff"/> : <><Ionicons name="sparkles" size={18} color="#fff"/><Text style={s.primaryText}>{title}</Text></>}</LinearGradient></Pressable>;
}

export default function App() {
  const [topic,setTopic]=useState('');
  const [language,setLanguage]=useState('Auto choose');
  const [visual,setVisual]=useState('Auto style');
  const [duration,setDuration]=useState('Auto');
  const [music,setMusic]=useState('Both');
  const [captions,setCaptions]=useState(true);
  const [autoPost,setAutoPost]=useState(false);
  const [facebook,setFacebook]=useState(false);
  const [approval,setApproval]=useState(true);
  const [loading,setLoading]=useState(false);
  const [job,setJob]=useState(null);
  const [tab,setTab]=useState('Create');

  const canCreate=topic.trim().length>=3 && !loading;
  const config=useMemo(()=>({topic:topic.trim(),language,visualStyle:visual,duration,musicMode:music,generateCaptions:captions,publishToFacebook:facebook,autoPost,requireApproval:approval}),[topic,language,visual,duration,music,captions,facebook,autoPost,approval]);

  async function createProject(){
    if(!canCreate) return;
    setLoading(true); setJob(null);
    try {
      if(!API_URL) throw new Error('AI backend abhi connect nahi hai. README mein setup steps diye gaye hain. Backend URL configure karne ke baad generation chalegi.');
      const response=await fetch(API_URL+'/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(config)});
      const data=await response.json();
      if(!response.ok) throw new Error(data.error || 'Project create nahi ho saka.');
      setJob(data);
      setTab('Projects');
    } catch(e) { Alert.alert('Setup required',e.message); }
    finally { setLoading(false); }
  }

  return <SafeAreaView style={s.safe}><StatusBar style="light"/><KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}>
    <View style={s.header}><View style={s.brandMark}><Ionicons name="videocam" size={21} color="#fff"/></View><View style={{flex:1}}><Text style={s.brand}>CINE AI</Text><Text style={s.tagline}>YOUR CREATIVE STUDIO</Text></View><View style={s.avatar}><Ionicons name="person" color="#C4B5FD" size={18}/></View></View>
    <View style={s.tabs}>{['Create','Projects','Settings'].map(t=><Pressable key={t} onPress={()=>setTab(t)} style={[s.tab,tab===t&&s.tabOn]}><Text style={[s.tabText,tab===t&&s.tabTextOn]}>{t}</Text></Pressable>)}</View>
    {tab==='Create' ? <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <LinearGradient colors={['#241B49','#11182B','#10131D']} style={s.hero}><View style={s.heroPill}><Ionicons name="sparkles" color="#C4B5FD" size={13}/><Text style={s.heroPillText}>AI VIDEO + MUSIC STUDIO</Text></View><Text style={s.heroTitle}>One topic.{ '\n' }A whole production.</Text><Text style={s.heroSub}>Describe your idea. Cine AI plans the video, soundtrack, lyrics and captions.</Text><View style={s.heroOrbs}><View style={s.orb1}/><View style={s.orb2}/></View></LinearGradient>
      <Section title="What should we create?" subtitle="Start with just one topic or idea."><TextInput value={topic} onChangeText={setTopic} placeholder="e.g. The lost city beneath the ocean..." placeholderTextColor="#74788A" multiline style={s.topicInput}/><Text style={s.hint}>Be as brief or detailed as you like.</Text></Section>
      <Section title="Language" subtitle="Auto choose lets AI match the topic."><View style={s.chips}>{languages.map(x=><Chip key={x} label={x} active={language===x} onPress={()=>setLanguage(x)}/>)}</View></Section>
      <Section title="Visual direction"><View style={s.chips}>{styles.map(x=><Chip key={x} label={x} active={visual===x} onPress={()=>setVisual(x)}/>)}</View></Section>
      <Section title="Video duration"><View style={s.chips}>{durations.map(x=><Chip key={x} label={x} active={duration===x} onPress={()=>setDuration(x)}/>)}</View></Section>
      <Section title="Music & vocals" subtitle="Choose the soundtrack format."><View style={s.chips}>{modes.map(x=><Chip key={x} label={x} active={music===x} onPress={()=>setMusic(x)}/>)}</View></Section>
      <Section title="Captions & publishing" subtitle="You stay in control of what goes public.">
        <View style={s.settingRow}><View style={s.settingIcon}><Ionicons name="text" color="#C4B5FD" size={18}/></View><View style={{flex:1}}><Text style={s.settingTitle}>Auto captions</Text><Text style={s.settingDesc}>Generate captions and post text</Text></View><Switch value={captions} onValueChange={setCaptions} trackColor={{true:'#7C3AED',false:'#383B49'}} thumbColor="#fff"/></View>
        <View style={s.settingRow}><View style={s.settingIcon}><Ionicons name="logo-facebook" color="#93C5FD" size={18}/></View><View style={{flex:1}}><Text style={s.settingTitle}>Facebook publishing</Text><Text style={s.settingDesc}>Connect a Facebook Page in Settings</Text></View><Switch value={facebook} onValueChange={setFacebook} trackColor={{true:'#7C3AED',false:'#383B49'}} thumbColor="#fff"/></View>
        {facebook ? <><View style={s.settingRow}><View style={{flex:1}}><Text style={s.settingTitle}>Post automatically</Text><Text style={s.settingDesc}>Skip the review step</Text></View><Switch value={autoPost} onValueChange={setAutoPost} trackColor={{true:'#7C3AED',false:'#383B49'}} thumbColor="#fff"/></View><View style={s.settingRow}><View style={{flex:1}}><Text style={s.settingTitle}>Require approval</Text><Text style={s.settingDesc}>Review video before publishing</Text></View><Switch value={approval} onValueChange={setApproval} trackColor={{true:'#7C3AED',false:'#383B49'}} thumbColor="#fff"/></View></> : null}
      </Section>
      <PrimaryButton title="Create my video" onPress={createProject} loading={loading}/>
      <Text style={s.footerNote}>AI generation and Facebook posting require provider credentials and backend setup. Your topic stays on this device until you submit.</Text>
    </ScrollView> : tab==='Projects' ? <ScrollView contentContainerStyle={s.content}><Text style={s.pageTitle}>Your projects</Text><Text style={s.muted}>Your generated videos and drafts will appear here.</Text>{job ? <View style={s.projectCard}><Text style={s.settingTitle}>{job.title || config.topic}</Text><Text style={s.settingDesc}>Status: {job.status || 'Queued'}</Text></View> : <View style={s.empty}><Ionicons name="film-outline" size={42} color="#77738F"/><Text style={s.emptyTitle}>No projects yet</Text><Text style={s.muted}>Create your first video to see it here.</Text><Pressable onPress={()=>setTab('Create')}><Text style={s.link}>Start creating →</Text></Pressable></View>}</ScrollView> : <ScrollView contentContainerStyle={s.content}><Text style={s.pageTitle}>Studio settings</Text><View style={s.infoCard}><Ionicons name="cloud-outline" size={24} color="#C4B5FD"/><Text style={s.settingTitle}>AI backend</Text><Text style={s.settingDesc}>Add your deployed API URL to API_URL in App.js. Configure AI video, music, speech and storage providers on the server. Never put secret API keys in this mobile app.</Text></View><View style={s.infoCard}><Ionicons name="logo-facebook" size={24} color="#93C5FD"/><Text style={s.settingTitle}>Facebook Page connection</Text><Text style={s.settingDesc}>Facebook OAuth, Page access token and publishing permissions must be configured securely on the backend before posting can work.</Text></View><View style={s.infoCard}><Ionicons name="shield-checkmark-outline" size={24} color="#86EFAC"/><Text style={s.settingTitle}>Privacy & approval</Text><Text style={s.settingDesc}>Approval mode is enabled by default. Review every video and caption before publishing.</Text></View></ScrollView>}
    </KeyboardAvoidingView></SafeAreaView>;
}

const s=StyleSheet.create({
 safe:{flex:1,backgroundColor:'#090B12'},header:{height:66,paddingHorizontal:20,flexDirection:'row',alignItems:'center',gap:12,borderBottomWidth:1,borderBottomColor:'#202231'},brandMark:{width:38,height:38,borderRadius:13,backgroundColor:'#7047D7',alignItems:'center',justifyContent:'center'},brand:{color:'#F7F5FF',fontSize:15,fontWeight:'900',letterSpacing:2},tagline:{color:'#85839A',fontSize:9,letterSpacing:1.7,marginTop:2},avatar:{width:34,height:34,borderRadius:17,backgroundColor:'#242039',alignItems:'center',justifyContent:'center'},tabs:{flexDirection:'row',paddingHorizontal:20,paddingTop:10,gap:8},tab:{paddingVertical:9,paddingHorizontal:15,borderRadius:20},tabOn:{backgroundColor:'#29213F'},tabText:{color:'#89899B',fontSize:13,fontWeight:'600'},tabTextOn:{color:'#D9CCFF'},content:{padding:20,paddingBottom:44},hero:{borderRadius:24,padding:22,overflow:'hidden',minHeight:220,justifyContent:'center',marginBottom:26},heroPill:{alignSelf:'flex-start',flexDirection:'row',alignItems:'center',gap:6,backgroundColor:'#FFFFFF15',paddingHorizontal:10,paddingVertical:6,borderRadius:20},heroPillText:{fontSize:9,color:'#D7CBFF',fontWeight:'800',letterSpacing:1},heroTitle:{fontSize:31,lineHeight:37,fontWeight:'900',color:'#fff',marginTop:16},heroSub:{fontSize:13,lineHeight:20,color:'#C2BED7',marginTop:8,maxWidth:270},heroOrbs:{position:'absolute',right:-20,bottom:-35,width:130,height:130,borderRadius:65,backgroundColor:'#8B5CF633'},orb1:{position:'absolute',right:32,top:-10,width:74,height:74,borderRadius:37,backgroundColor:'#A78BFA20'},orb2:{position:'absolute',right:0,bottom:8,width:48,height:48,borderRadius:24,backgroundColor:'#38BDF822'},section:{marginBottom:26},sectionTitle:{fontSize:17,fontWeight:'800',color:'#F2F0FA'},muted:{color:'#9292A5',fontSize:12,lineHeight:18,marginTop:5},topicInput:{marginTop:13,minHeight:108,backgroundColor:'#151824',borderColor:'#303247',borderWidth:1,borderRadius:16,padding:15,color:'#fff',fontSize:14,textAlignVertical:'top'},hint:{color:'#74788A',fontSize:11,marginTop:7},chips:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:2},chip:{paddingHorizontal:13,paddingVertical:10,borderRadius:22,borderWidth:1,borderColor:'#303247',backgroundColor:'#131722',minHeight:40,justifyContent:'center'},chipActive:{backgroundColor:'#33245B',borderColor:'#8B5CF6'},chipText:{fontSize:12,color:'#A7A7B8',fontWeight:'600'},chipTextActive:{color:'#E5D9FF'},settingRow:{flexDirection:'row',alignItems:'center',paddingVertical:13,borderBottomWidth:1,borderBottomColor:'#242735',gap:12},settingIcon:{width:36,height:36,borderRadius:12,backgroundColor:'#29213F',alignItems:'center',justifyContent:'center'},settingTitle:{color:'#F0EFF8',fontSize:13,fontWeight:'700'},settingDesc:{color:'#898B9E',fontSize:11,lineHeight:16,marginTop:3},primary:{borderRadius:16,overflow:'hidden',marginTop:4,minHeight:54},primaryInner:{minHeight:54,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:9},primaryText:{color:'#fff',fontWeight:'800',fontSize:15},footerNote:{fontSize:10,lineHeight:16,color:'#737588',textAlign:'center',marginTop:14},pageTitle:{fontSize:27,fontWeight:'900',color:'#fff',marginBottom:8},empty:{marginTop:80,alignItems:'center',gap:10},emptyTitle:{fontSize:17,color:'#F2F0FA',fontWeight:'800'},link:{color:'#C4B5FD',fontSize:13,fontWeight:'700',marginTop:8},projectCard:{padding:16,backgroundColor:'#171A27',borderRadius:16,marginTop:20},infoCard:{padding:18,backgroundColor:'#171A27',borderRadius:18,marginTop:14,gap:9}
});