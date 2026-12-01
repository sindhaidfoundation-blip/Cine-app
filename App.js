import React, { useMemo, useState } from "react";
import {
  SafeAreaView, View, Text, TextInput, ScrollView, Pressable,
  StatusBar, StyleSheet, Platform
} from "react-native";
import { VideoView, useVideoPlayer } from "expo-video";

const C = {
  bg: "#090B12", panel: "#121622", panel2: "#1A2030",
  text: "#F7F8FC", muted: "#9AA3B5", red: "#E5093B",
  line: "#252C3B", gold: "#F2C46D", green: "#70D6A2"
};

// Sample catalogue only. Playback URLs remain empty until the exact video
// copy and commercial streaming rights have been verified.
const TITLES = [
  { id: "bbb", title: "Big Buck Bunny", year: "2008", kind: "Movie", genre: "Animation", duration: "10 min", badge: "OPEN FILM", description: "A gentle animated comedy from the Blender open-movie project.", language: "English", source: "" },
  { id: "sintel", title: "Sintel", year: "2010", kind: "Movie", genre: "Fantasy", duration: "15 min", badge: "OPEN FILM", description: "A fantasy adventure short film from the Blender open-movie project.", language: "English", source: "" },
  { id: "tears", title: "Tears of Steel", year: "2012", kind: "Movie", genre: "Sci-Fi", duration: "12 min", badge: "OPEN FILM", description: "A science-fiction short film produced by the Blender Institute.", language: "English", source: "" },
  { id: "elephants", title: "Elephants Dream", year: "2006", kind: "Movie", genre: "Animation", duration: "11 min", badge: "OPEN FILM", description: "An experimental animated film from the Blender open-movie project.", language: "English", source: "" },
  { id: "cosmos", title: "Cosmos Laundromat", year: "2015", kind: "Movie", genre: "Fantasy", duration: "12 min", badge: "OPEN FILM", description: "A surreal animated short about second chances.", language: "English", source: "" },
  { id: "morocco", title: "Morocco", year: "1930", kind: "Movie", genre: "Romance", duration: "Coming soon", badge: "RIGHTS CHECK", description: "Classic romantic drama. Full-length playback is not enabled until the exact copy and applicable rights are verified.", language: "English", source: "" },
  { id: "woman", title: "A Woman of Affairs", year: "1928", kind: "Movie", genre: "Romance", duration: "Coming soon", badge: "RIGHTS CHECK", description: "Classic romantic drama. Full-length playback is not enabled until the exact copy and applicable rights are verified.", language: "English", source: "" },
  { id: "daughters", title: "Our Dancing Daughters", year: "1928", kind: "Movie", genre: "Romance", duration: "Coming soon", badge: "RIGHTS CHECK", description: "Classic romantic drama. Full-length playback is not enabled until the exact copy and applicable rights are verified.", language: "English", source: "" },
  { id: "space", title: "NASA: A Tour of the Moon", year: "Sample", kind: "Documentary", genre: "Space", duration: "Short video", badge: "SOURCE NEEDED", description: "Documentary collection placeholder. Add a specific NASA video and verify its media-use terms before publishing.", language: "English", source: "" },
  { id: "nature", title: "Wild Earth: Nature Stories", year: "Sample", kind: "Documentary", genre: "Nature", duration: "Coming soon", badge: "SOURCE NEEDED", description: "Nature documentary collection placeholder. Add only a video with verified reuse and commercial streaming rights.", language: "English", source: "" }
];

const COPY = {
  en: {
    home: "Home", search: "Search", saved: "My List", admin: "Admin",
    discover: "Discover", featured: "FEATURED", trending: "Popular on Cine",
    movies: "Movies", docs: "Documentaries", categories: "Browse categories",
    searchHint: "Search movies, documentaries...", viewAll: "See all",
    play: "Watch", details: "Details", add: "Add to My List", remove: "Remove from My List",
    empty: "Your list is empty", emptyHint: "Save movies and documentaries to find them here.",
    noResults: "No titles found", back: "Back", rights: "Playback unavailable",
    rightsHint: "A verified, licensed video source has not been added for this title yet.",
    playerNote: "Cine will enable full-length playback after the exact video and commercial streaming rights are verified.",
    adminTitle: "Content manager", adminHint: "Owner tools will connect to a secure backend in a later build.",
    adminOne: "Catalogue entries are sample data in this starter version.",
    adminTwo: "Ad placements are not active. Add your approved ad-network IDs before launch.",
    language: "اردو", all: "All", romance: "Romance", animation: "Animation",
    sciFi: "Sci-Fi", fantasy: "Fantasy", documentary: "Documentary"
  },
  ur: {
    home: "ہوم", search: "تلاش", saved: "میری فہرست", admin: "ایڈمن",
    discover: "دریافت کریں", featured: "نمایاں", trending: "Cine پر مقبول",
    movies: "فلمیں", docs: "دستاویزی فلمیں", categories: "اقسام دیکھیں",
    searchHint: "فلم یا ڈاکیومنٹری تلاش کریں...", viewAll: "سب دیکھیں",
    play: "دیکھیں", details: "تفصیل", add: "میری فہرست میں شامل کریں", remove: "فہرست سے ہٹائیں",
    empty: "آپ کی فہرست خالی ہے", emptyHint: "پسندیدہ فلمیں یہاں محفوظ کریں۔",
    noResults: "کوئی فلم نہیں ملی", back: "واپس", rights: "ویڈیو دستیاب نہیں",
    rightsHint: "اس فلم کا تصدیق شدہ اور لائسنس یافتہ ویڈیو سورس ابھی شامل نہیں۔",
    playerNote: "مکمل فلم صرف ویڈیو اور اسٹریمنگ حقوق کی تصدیق کے بعد چلائی جائے گی۔",
    adminTitle: "مواد کا انتظام", adminHint: "ایڈمن ٹولز بعد میں محفوظ بیک اینڈ سے منسلک ہوں گے۔",
    adminOne: "اس ابتدائی ورژن میں کیٹلاگ نمونہ ڈیٹا ہے۔",
    adminTwo: "اشتہارات ابھی فعال نہیں۔",
    language: "English", all: "سب", romance: "رومانس", animation: "اینیمیشن",
    sciFi: "سائنس فکشن", fantasy: "فینٹسی", documentary: "ڈاکیومنٹری"
  }
};

function Poster({ item, large = false }) {
  const palettes = {
    Animation: ["#275C62", "#142A39"], Fantasy: ["#574078", "#211C3A"],
    "Sci-Fi": ["#245078", "#101C38"], Romance: ["#7B3D56", "#2B1B32"],
    Space: ["#263C70", "#11172D"], Nature: ["#426B4C", "#172B27"]
  };
  const colors = palettes[item.genre] || ["#3A465D", "#171D2C"];
  return (
    <View style={[styles.poster, large && styles.posterLarge, { backgroundColor: colors[0] }]}>
      <View style={[styles.posterGlow, { backgroundColor: colors[1] }]} />
      <Text style={styles.posterTag}>{item.badge}</Text>
      <Text style={[styles.posterEmoji, large && { fontSize: 54 }]}>
        {item.genre === "Romance" ? "♡" : item.genre === "Sci-Fi" || item.genre === "Space" ? "✦" : item.genre === "Nature" ? "❋" : item.genre === "Fantasy" ? "✧" : "▶"}
      </Text>
      <Text numberOfLines={2} style={[styles.posterTitle, large && styles.posterTitleLarge]}>{item.title}</Text>
      <Text style={styles.posterYear}>{item.year}  •  {item.genre}</Text>
    </View>
  );
}

function Tab({ label, active, onPress, icon }) {
  return (
    <Pressable onPress={onPress} style={styles.tab}>
      <Text style={[styles.tabIcon, active && { color: C.red }]}>{icon}</Text>
      <Text style={[styles.tabLabel, active && { color: C.text }]}>{label}</Text>
    </Pressable>
  );
}

function PlayerScreen({ item, onBack, t }) {
  const player = useVideoPlayer(item.source || null, p => { p.loop = false; });
  if (!item.source) {
    return (
      <View style={styles.playerPage}>
        <Pressable onPress={onBack} style={styles.backButton}><Text style={styles.backText}>‹  {t.back}</Text></Pressable>
        <View style={styles.playerEmpty}>
          <Text style={styles.playerIcon}>▶</Text>
          <Text style={styles.playerTitle}>{t.rights}</Text>
          <Text style={styles.playerDescription}>{t.rightsHint}</Text>
          <Text style={styles.playerFoot}>{t.playerNote}</Text>
        </View>
      </View>
    );
  }
  return (
    <View style={styles.playerPage}>
      <Pressable onPress={onBack} style={styles.backButton}><Text style={styles.backText}>‹  {t.back}</Text></Pressable>
      <VideoView player={player} style={styles.video} nativeControls contentFit="contain" />
      <Text style={styles.playerTitle}>{item.title}</Text>
    </View>
  );
}

export default function App() {
  const [lang, setLang] = useState("en");
  const [tab, setTab] = useState("home");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [selected, setSelected] = useState(null);
  const [favourites, setFavourites] = useState([]);
  const t = COPY[lang];

  const visible = useMemo(() => TITLES.filter(x => {
    const q = query.trim().toLowerCase();
    const matchesQuery = !q || [x.title, x.genre, x.kind, x.description].join(" ").toLowerCase().includes(q);
    const matchesFilter = filter === "All" || x.kind === filter || x.genre === filter;
    const matchesTab = tab !== "docs" || x.kind === "Documentary";
    return matchesQuery && matchesFilter && matchesTab;
  }), [query, filter, tab]);

  const toggleFavourite = id => setFavourites(old => old.includes(id) ? old.filter(x => x !== id) : [...old, id]);
  const openTitle = item => { setSelected(item); setTab("detail"); };
  const list = tab === "saved" ? TITLES.filter(x => favourites.includes(x.id)) : visible;
  const isUrdu = lang === "ur";

  if (tab === "player" && selected) {
    return <SafeAreaView style={styles.safe}><StatusBar barStyle="light-content" backgroundColor={C.bg} /><PlayerScreen item={selected} onBack={() => setTab("detail")} t={t} /></SafeAreaView>;
  }

  if (tab === "detail" && selected) {
    const saved = favourites.includes(selected.id);
    return (
      <SafeAreaView style={styles.safe}>
        <StatusBar barStyle="light-content" backgroundColor={C.bg} />
        <ScrollView contentContainerStyle={styles.detailPage}>
          <Pressable onPress={() => setTab("home")} style={styles.backButton}><Text style={styles.backText}>‹  {t.back}</Text></Pressable>
          <Poster item={selected} large />
          <Text style={styles.detailTitle}>{selected.title}</Text>
          <Text style={styles.meta}>{selected.year}  •  {selected.kind}  •  {selected.duration}</Text>
          <Text style={styles.description}>{selected.description}</Text>
          <Pressable onPress={() => setTab("player")} style={styles.primaryButton}><Text style={styles.primaryButtonText}>▶  {t.play}</Text></Pressable>
          <Pressable onPress={() => toggleFavourite(selected.id)} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{saved ? "✓  " + t.remove : "+  " + t.add}</Text></Pressable>
          <View style={styles.notice}><Text style={styles.noticeTitle}>{t.rights}</Text><Text style={styles.noticeText}>{t.rightsHint}</Text></View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const categories = [
    { key: "All", label: t.all }, { key: "Romance", label: t.romance },
    { key: "Animation", label: t.animation }, { key: "Sci-Fi", label: t.sciFi },
    { key: "Fantasy", label: t.fantasy }, { key: "Documentary", label: t.documentary }
  ];

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor={C.bg} />
      <View style={styles.header}>
        <View><Text style={styles.logo}>CINE<Text style={styles.logoDot}>.</Text></Text><Text style={styles.tagline}>{t.discover}</Text></View>
        <Pressable onPress={() => setLang(lang === "en" ? "ur" : "en")} style={styles.langButton}><Text style={styles.langText}>{t.language}</Text></Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {tab === "admin" ? (
          <View style={styles.adminPanel}>
            <Text style={styles.sectionTitle}>{t.adminTitle}</Text>
            <Text style={styles.description}>{t.adminHint}</Text>
            <View style={styles.notice}><Text style={styles.noticeText}>• {t.adminOne}</Text><Text style={styles.noticeText}>• {t.adminTwo}</Text></View>
            <Text style={styles.smallLabel}>CATALOGUE ENTRIES: {TITLES.length}</Text>
            <Text style={styles.smallLabel}>SAVED TITLES: {favourites.length}</Text>
            <Text style={styles.smallLabel}>AD NETWORK: NOT CONFIGURED</Text>
          </View>
        ) : (
          <>
            {tab !== "saved" && (
              <>
                <View style={styles.hero}>
                  <Text style={styles.heroEyebrow}>{t.featured}  •  CINE ORIGINALS</Text>
                  <Text style={styles.heroTitle}>Stories worth{ "\n" }staying for.</Text>
                  <Text style={styles.heroSubtitle}>Movies & documentaries, all in one place.</Text>
                  <Pressable onPress={() => openTitle(TITLES[0])} style={styles.heroButton}><Text style={styles.heroButtonText}>{t.details}  ›</Text></Pressable>
                </View>
                <Text style={styles.sectionTitle}>{t.categories}</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                  {categories.map(c => <Pressable key={c.key} onPress={() => setFilter(c.key)} style={[styles.chip, filter === c.key && styles.chipActive]}><Text style={[styles.chipText, filter === c.key && styles.chipTextActive]}>{c.label}</Text></Pressable>)}
                </ScrollView>
              </>
            )}
            {tab === "search" && <TextInput value={query} onChangeText={setQuery} placeholder={t.searchHint} placeholderTextColor={C.muted} style={styles.searchInput} returnKeyType="search" />}
            <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>{tab === "saved" ? t.saved : tab === "docs" ? t.docs : query ? t.search : t.trending}</Text><Text style={styles.count}>{list.length} TITLES</Text></View>
            {list.length === 0 ? <View style={styles.empty}><Text style={styles.emptyTitle}>{tab === "saved" ? t.empty : t.noResults}</Text><Text style={styles.description}>{t.emptyHint}</Text></View> : (
              <View style={styles.grid}>{list.map(item => <Pressable key={item.id} onPress={() => openTitle(item)} style={styles.card}><Poster item={item} /><Text style={styles.cardTitle} numberOfLines={1}>{item.title}</Text><Text style={styles.cardMeta}>{item.year}  •  {item.genre}</Text></Pressable>)}</View>
            )}
          </>
        )}
      </ScrollView>

      <View style={styles.bottomNav}>
        <Tab icon="⌂" label={t.home} active={tab === "home"} onPress={() => { setTab("home"); setFilter("All"); setQuery(""); }} />
        <Tab icon="⌕" label={t.search} active={tab === "search"} onPress={() => { setTab("search"); setQuery(""); }} />
        <Tab icon="▣" label={t.docs} active={tab === "docs"} onPress={() => { setTab("docs"); setFilter("All"); }} />
        <Tab icon="♡" label={t.saved} active={tab === "saved"} onPress={() => setTab("saved")} />
        <Tab icon="⚙" label={t.admin} active={tab === "admin"} onPress={() => setTab("admin")} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg, paddingTop: Platform.OS === "android" ? 4 : 0 },
  header: { paddingHorizontal: 22, paddingTop: 10, paddingBottom: 15, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  logo: { color: C.text, fontSize: 27, fontWeight: "900", letterSpacing: 3 },
  logoDot: { color: C.red }, tagline: { color: C.muted, fontSize: 11, marginTop: 1, letterSpacing: 1 },
  langButton: { borderWidth: 1, borderColor: C.line, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 9, minHeight: 40, justifyContent: "center" },
  langText: { color: C.text, fontSize: 12, fontWeight: "700" },
  content: { paddingHorizontal: 20, paddingBottom: 24 },
  hero: { height: 240, backgroundColor: "#27223B", borderRadius: 22, padding: 22, justifyContent: "flex-end", overflow: "hidden", marginBottom: 27 },
  heroEyebrow: { color: "#E6AFC2", fontSize: 10, fontWeight: "800", letterSpacing: 1.6, marginBottom: 12 },
  heroTitle: { color: "#FFFFFF", fontSize: 34, fontWeight: "900", lineHeight: 37 },
  heroSubtitle: { color: "#D4CDDE", fontSize: 12, marginTop: 9 },
  heroButton: { backgroundColor: C.red, borderRadius: 9, paddingHorizontal: 17, paddingVertical: 11, alignSelf: "flex-start", marginTop: 16, minHeight: 42, justifyContent: "center" },
  heroButtonText: { color: "#FFFFFF", fontWeight: "800", fontSize: 12 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 20, marginBottom: 13 },
  sectionTitle: { color: C.text, fontSize: 19, fontWeight: "800", marginBottom: 13 },
  count: { color: C.muted, fontSize: 9, letterSpacing: 1, fontWeight: "800" },
  chips: { gap: 8, paddingBottom: 8 },
  chip: { borderRadius: 22, borderWidth: 1, borderColor: C.line, paddingHorizontal: 15, paddingVertical: 9, minHeight: 38, justifyContent: "center" },
  chipActive: { backgroundColor: C.red, borderColor: C.red },
  chipText: { color: C.muted, fontSize: 11, fontWeight: "700" },
  chipTextActive: { color: "#FFFFFF" },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 18 },
  card: { width: "48%", marginBottom: 2 },
  poster: { height: 185, borderRadius: 14, padding: 12, overflow: "hidden", justifyContent: "space-between" },
  posterLarge: { height: 300, borderRadius: 20, padding: 20, marginBottom: 20 },
  posterGlow: { position: "absolute", width: 210, height: 210, borderRadius: 110, top: 35, right: -75, opacity: 0.8 },
  posterTag: { color: "#FFFFFF", fontSize: 8, fontWeight: "900", letterSpacing: 1.2 },
  posterEmoji: { color: "#FFFFFF", fontSize: 34, fontWeight: "300", textAlign: "center", opacity: 0.9 },
  posterTitle: { color: "#FFFFFF", fontSize: 17, fontWeight: "900", lineHeight: 19 },
  posterTitleLarge: { fontSize: 28, lineHeight: 31 },
  posterYear: { color: "#E4E6ED", fontSize: 9, marginTop: 3 },
  cardTitle: { color: C.text, fontSize: 13, fontWeight: "800", marginTop: 8 },
  cardMeta: { color: C.muted, fontSize: 10, marginTop: 3 },
  searchInput: { backgroundColor: C.panel, color: C.text, borderRadius: 12, paddingHorizontal: 15, paddingVertical: 13, fontSize: 14, borderWidth: 1, borderColor: C.line, marginTop: 8 },
  bottomNav: { flexDirection: "row", borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.bg, paddingTop: 8, paddingBottom: Platform.OS === "android" ? 10 : 18, justifyContent: "space-around" },
  tab: { minWidth: 54, minHeight: 48, alignItems: "center", justifyContent: "center", gap: 2 },
  tabIcon: { color: C.muted, fontSize: 19 }, tabLabel: { color: C.muted, fontSize: 9, fontWeight: "700" },
  detailPage: { padding: 20, paddingBottom: 40 },
  backButton: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start", paddingRight: 18 },
  backText: { color: C.text, fontSize: 15, fontWeight: "700" },
  detailTitle: { color: C.text, fontSize: 28, fontWeight: "900", marginTop: 4 },
  meta: { color: C.muted, fontSize: 12, marginTop: 8 },
  description: { color: "#C0C6D2", fontSize: 14, lineHeight: 22, marginTop: 14 },
  primaryButton: { backgroundColor: C.red, borderRadius: 11, minHeight: 48, justifyContent: "center", alignItems: "center", marginTop: 22 },
  primaryButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "900" },
  secondaryButton: { backgroundColor: C.panel2, borderRadius: 11, minHeight: 48, justifyContent: "center", alignItems: "center", marginTop: 10 },
  secondaryButtonText: { color: C.text, fontSize: 13, fontWeight: "800" },
  notice: { borderWidth: 1, borderColor: "#4A3C2B", backgroundColor: "#211D18", padding: 14, borderRadius: 12, marginTop: 20 },
  noticeTitle: { color: C.gold, fontWeight: "800", fontSize: 12 },
  noticeText: { color: "#D4C6B2", fontSize: 11, lineHeight: 18, marginTop: 6 },
  playerPage: { flex: 1, padding: 20 },
  playerEmpty: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 22 },
  playerIcon: { color: C.red, fontSize: 50, marginBottom: 16 },
  playerTitle: { color: C.text, fontSize: 21, fontWeight: "900", textAlign: "center" },
  playerDescription: { color: C.muted, fontSize: 13, lineHeight: 20, textAlign: "center", marginTop: 10 },
  playerFoot: { color: "#D3B98D", fontSize: 11, lineHeight: 18, textAlign: "center", marginTop: 22 },
  video: { width: "100%", aspectRatio: 16 / 9, backgroundColor: "#000", marginTop: 15, marginBottom: 20 },
  empty: { paddingVertical: 45, alignItems: "center" },
  emptyTitle: { color: C.text, fontSize: 17, fontWeight: "800" },
  adminPanel: { paddingTop: 22 },
  adminHint: { color: C.muted },
  smallLabel: { color: C.green, fontSize: 11, fontWeight: "800", letterSpacing: 1, marginTop: 22 }
});