import React, { useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import {
  Activity, AudioLines, BookOpen, Bookmark, CheckCircle2, ChevronRight,
  CircleHelp, ClipboardList, GraduationCap, LayoutDashboard, LogOut,
  Menu, PlayCircle, Plus, Search, Settings, ShieldCheck, Sparkles,
  Users, Volume2, X, FileText, Brain, Video, Download, RefreshCw
} from "lucide-react";
import { supabase, supabaseConfigured } from "./supabase";

const starterSubjects = ["Business Analytics", "Financial Management", "Marketing", "Economics", "Computer Science"];
const sampleNotes = `## Introduction\nMachine learning is a branch of artificial intelligence that enables computer systems to learn patterns from data and make predictions.\n\n## Meaning\nIt uses algorithms and statistical models to identify patterns without requiring every rule to be programmed manually.\n\n## Key characteristics\n- Learns from examples and data.\n- Improves when trained with suitable data.\n- Can support classification, prediction and clustering.\n\n## Applications\n- Recommendation systems\n- Fraud detection\n- Medical image analysis\n- Demand forecasting\n\n## Advantages\n- Helps analyse large datasets.\n- Can automate repetitive prediction tasks.\n\n## Limitations\n- Results depend on data quality.\n- Models can make mistakes and require evaluation.\n\n## Conclusion\nMachine learning is useful when a problem can be described through data and its predictions are checked by people.`;

const emptyForm = { subject: "", topic: "", subtopic: "", level: "Medium", questionCount: 8 };

function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({ name: "", email: "", password: "" });
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const [page, setPage] = useState("dashboard");
  const [mobileNav, setMobileNav] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [notes, setNotes] = useState("");
  const [questions, setQuestions] = useState([]);
  const [saved, setSaved] = useState([]);
  const [history, setHistory] = useState([]);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState("notes");
  const [answers, setAnswers] = useState({});
  const [evaluation, setEvaluation] = useState(null);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    async function loadProfile() {
      if (!session?.user) { setProfile(null); return; }
      const { data } = await supabase.from("profiles").select("*").eq("id", session.user.id).maybeSingle();
      setProfile(data || { id: session.user.id, full_name: session.user.user_metadata?.full_name || session.user.email, role: "student" });
      const { data: savedRows } = await supabase.from("saved_items").select("*").eq("user_id", session.user.id).order("created_at", { ascending: false });
      setSaved(savedRows || []);
      const { data: historyRows } = await supabase.from("study_history").select("*").eq("user_id", session.user.id).order("created_at", { ascending: false }).limit(20);
      setHistory(historyRows || []);
      const { data: resultRows } = await supabase.from("assessment_results").select("*").eq("user_id", session.user.id).order("created_at", { ascending: false }).limit(20);
      setResults(resultRows || []);
    }
    loadProfile();
  }, [session]);

  const displayName = profile?.full_name || session?.user?.email?.split("@")[0] || "Learner";
  const isAdmin = profile?.role === "admin";
  const filteredSaved = saved.filter(x => `${x.title || ""} ${x.subject || ""} ${x.topic || ""}`.toLowerCase().includes(search.toLowerCase()));

  async function authenticate(e) {
    e.preventDefault(); setAuthError(""); setAuthBusy(true);
    try {
      if (!supabaseConfigured) throw new Error("Add your Supabase URL and publishable/anon key to .env.local before signing in.");
      if (authMode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: authForm.email, password: authForm.password,
          options: { data: { full_name: authForm.name } }
        });
        if (error) throw error;
        if (data.session) setNotice("Account created successfully.");
        else setNotice("Account created. Check your email if email confirmation is enabled.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: authForm.email, password: authForm.password });
        if (error) throw error;
      }
    } catch (err) { setAuthError(err.message || "Unable to authenticate."); }
    finally { setAuthBusy(false); }
  }

  async function signOut() {
    if (supabase) await supabase.auth.signOut();
    setSession(null); setProfile(null); setPage("dashboard");
  }

  async function callAI(task, payload) {
    const response = await fetch("/api/generate", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ task, ...payload })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "AI request failed.");
    return data;
  }

  async function generateNotes() {
    if (!form.subject || !form.topic) { setError("Please enter at least a subject and topic."); return; }
    setLoading(true); setError(""); setNotice(""); setNotes(""); setQuestions([]); setEvaluation(null);
    try {
      const data = await callAI("notes", { subject: form.subject, topic: form.topic, subtopic: form.subtopic });
      setNotes(data.content);
      await saveHistory("notes", data.content);
      setNotice("Study notes generated successfully.");
    } catch (err) {
      setError(err.message);
      if (err.message.includes("not configured")) setNotes(sampleNotes);
    } finally { setLoading(false); }
  }

  async function generateQuestions() {
    if (!form.subject || !form.topic) { setError("Please enter at least a subject and topic."); return; }
    setLoading(true); setError(""); setNotice(""); setQuestions([]); setEvaluation(null);
    try {
      const data = await callAI("questions", { subject: form.subject, topic: form.topic, subtopic: form.subtopic, level: form.level, count: Number(form.questionCount) });
      setQuestions(data.questions || []);
      setAnswers({});
      await saveHistory("questions", JSON.stringify(data.questions || []));
      setNotice("New questions generated.");
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }

  async function saveHistory(kind, content) {
    if (!supabase || !session?.user) return;
    await supabase.from("study_history").insert({
      user_id: session.user.id, subject: form.subject, topic: form.topic,
      subtopic: form.subtopic, content_type: kind, content
    });
    const { data } = await supabase.from("study_history").select("*").eq("user_id", session.user.id).order("created_at", { ascending: false }).limit(20);
    setHistory(data || []);
  }

  async function saveCurrent() {
    if (!session?.user) { setNotice("Sign in to save material to your account."); return; }
    const content = activeTab === "notes" ? notes : JSON.stringify(questions);
    if (!content) { setNotice("Generate content before saving."); return; }
    const { error: saveError } = await supabase.from("saved_items").insert({
      user_id: session.user.id, title: `${form.topic} — ${activeTab}`, subject: form.subject,
      topic: form.topic, content_type: activeTab, content
    });
    if (saveError) setError(saveError.message);
    else {
      setNotice("Saved to your question bank.");
      const { data } = await supabase.from("saved_items").select("*").eq("user_id", session.user.id).order("created_at", { ascending: false });
      setSaved(data || []);
    }
  }

  async function evaluateAnswers() {
    if (!questions.length) return;
    setLoading(true); setError(""); setEvaluation(null);
    try {
      const data = await callAI("evaluate", {
        subject: form.subject, topic: form.topic,
        questions: questions.map((q, i) => ({ question: q.question, expected_answer: q.answer, student_answer: answers[i] || "" }))
      });
      setEvaluation(data);
      if (session?.user && supabase) {
        await supabase.from("assessment_results").insert({
          user_id: session.user.id, subject: form.subject, topic: form.topic,
          score: Number(data.score || 0), total: Number(data.total || questions.length),
          feedback: data.feedback || ""
        });
      }
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }

  function downloadNotes() {
    if (!notes) return;
    const blob = new Blob([notes], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob); const a = document.createElement("a");
    a.href = url; a.download = `${(form.topic || "study-notes").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.md`;
    a.click(); URL.revokeObjectURL(url);
  }

  function speakNotes() {
    if (!notes || !("speechSynthesis" in window)) { setError("Text-to-Speech is not available in this browser."); return; }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(notes.replace(/[#*_`>-]/g, " "));
    utterance.rate = 0.95; window.speechSynthesis.speak(utterance);
  }

  const nav = [
    { id: "dashboard", label: "Overview", icon: LayoutDashboard },
    { id: "generator", label: "AI Study Generator", icon: Sparkles },
    { id: "questionbank", label: "Question Bank", icon: Bookmark },
    { id: "assessment", label: "Practice & Evaluation", icon: ClipboardList },
    { id: "audio", label: "Audio Learning", icon: AudioLines },
    { id: "videos", label: "Video Learning", icon: Video },
    ...(isAdmin ? [{ id: "admin", label: "Admin Panel", icon: ShieldCheck }] : [])
  ];

  if (!session) return <AuthScreen authMode={authMode} setAuthMode={setAuthMode} authForm={authForm} setAuthForm={setAuthForm} authenticate={authenticate} authBusy={authBusy} authError={authError} notice={notice} />;

  return (
    <div className="app-shell">
      {mobileNav && <div className="mobile-overlay" onClick={() => setMobileNav(false)} />}
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <div className="brand"><div className="brand-mark"><GraduationCap size={22}/></div><div><b>LearnMate<span>AI</span></b><small>SMART LEARNING</small></div><button className="icon-btn close-nav" onClick={() => setMobileNav(false)}><X/></button></div>
        <div className="workspace-label">WORKSPACE</div>
        <nav>{nav.map(item => <button key={item.id} className={`nav-item ${page === item.id ? "active" : ""}`} onClick={() => { setPage(item.id); setMobileNav(false); }}><item.icon size={18}/><span>{item.label}</span>{page === item.id && <ChevronRight size={16} className="nav-chevron"/>}</button>)}</nav>
        <div className="sidebar-bottom"><div className="help-card"><div className="help-icon"><CircleHelp size={18}/></div><b>Need help?</b><p>Explore your learning workspace and tools.</p></div><button className="nav-item" onClick={() => setPage("settings")}><Settings size={18}/>Settings</button><button className="nav-item" onClick={signOut}><LogOut size={18}/>Sign out</button></div>
        <div className="sidebar-foot">LEARN SMARTER. EVERY DAY.</div>
      </aside>
      <main className="main-area">
        <header className="topbar"><div className="top-left"><button className="icon-btn mobile-menu" onClick={() => setMobileNav(true)}><Menu/></button><div><div className="eyebrow">LEARNING WORKSPACE</div><h2>{nav.find(n => n.id === page)?.label || (page === "settings" ? "Settings" : "Learning Workspace")}</h2></div></div><div className="top-actions"><div className="top-date">Your personal learning space</div><div className="avatar">{displayName.slice(0,1).toUpperCase()}</div><div className="user-meta"><b>{displayName}</b><small>{isAdmin ? "Administrator" : "Student"}</small></div></div></header>
        <div className="content">
          {error && <div className="alert error"><X size={17}/>{error}<button onClick={() => setError("")}><X size={15}/></button></div>}
          {notice && <div className="alert success"><CheckCircle2 size={17}/>{notice}<button onClick={() => setNotice("")}><X size={15}/></button></div>}
          {page === "dashboard" && <Dashboard displayName={displayName} history={history} saved={saved} results={results} setPage={setPage}/>}
          {page === "generator" && <Generator form={form} setForm={setForm} loading={loading} generateNotes={generateNotes} generateQuestions={generateQuestions} notes={notes} questions={questions} activeTab={activeTab} setActiveTab={setActiveTab} saveCurrent={saveCurrent} downloadNotes={downloadNotes} speakNotes={speakNotes} answers={answers} setAnswers={setAnswers} evaluateAnswers={evaluateAnswers} evaluation={evaluation}/>}
          {page === "questionbank" && <QuestionBank saved={filteredSaved} search={search} setSearch={setSearch}/>}
          {page === "assessment" && <Assessment results={results} questions={questions} answers={answers} setAnswers={setAnswers} evaluateAnswers={evaluateAnswers} evaluation={evaluation} loading={loading}/>}
          {page === "audio" && <AudioPage notes={notes} speakNotes={speakNotes} setPage={setPage}/>}
          {page === "videos" && <VideoPage form={form} setForm={setForm}/>}
          {page === "admin" && <AdminPage profile={profile}/>}
          {page === "settings" && <SettingsPage profile={profile} session={session}/>}
        </div>
      </main>
    </div>
  );
}

function AuthScreen({ authMode, setAuthMode, authForm, setAuthForm, authenticate, authBusy, authError, notice }) {
  return <div className="auth-layout"><div className="auth-visual"><div className="auth-logo"><GraduationCap/> LearnMate<span>AI</span></div><div className="auth-copy"><div className="pill"><Sparkles size={14}/> YOUR AI LEARNING COMPANION</div><h1>Learn better.<br/><em>Achieve more.</em></h1><p>Turn any subject into clear study notes, practice questions and a learning path made for you.</p><div className="auth-features"><span><BookOpen/> Smart study notes</span><span><Brain/> AI question generation</span><span><Volume2/> Learn by listening</span></div></div><div className="auth-visual-foot">A smarter way to study, one topic at a time.</div></div><div className="auth-panel"><form className="auth-form" onSubmit={authenticate}><div className="form-kicker">WELCOME TO LEARNMATE AI</div><h2>{authMode === "login" ? "Welcome back" : "Create your account"}</h2><p className="muted">{authMode === "login" ? "Sign in to continue your learning journey." : "Join the workspace and start learning smarter."}</p>{authMode === "signup" && <label>Full name<input required value={authForm.name} onChange={e => setAuthForm({...authForm,name:e.target.value})} placeholder="Your name"/></label>}<label>Email address<input type="email" required value={authForm.email} onChange={e => setAuthForm({...authForm,email:e.target.value})} placeholder="you@example.com"/></label><label>Password<input type="password" minLength="6" required value={authForm.password} onChange={e => setAuthForm({...authForm,password:e.target.value})} placeholder="At least 6 characters"/></label>{authError && <div className="form-error">{authError}</div>}{notice && <div className="form-success">{notice}</div>}<button className="primary-btn full" disabled={authBusy}>{authBusy ? "Please wait..." : authMode === "login" ? "Sign in" : "Create account"}<ChevronRight size={17}/></button><div className="auth-switch">{authMode === "login" ? "New to LearnMate AI?" : "Already have an account?"} <button type="button" onClick={() => setAuthMode(authMode === "login" ? "signup" : "login")}>{authMode === "login" ? "Create account" : "Sign in"}</button></div><div className="secure-note"><ShieldCheck size={15}/> Secure authentication powered by Supabase</div></form></div></div>;
}

function Dashboard({ displayName, history, saved, results, setPage }) {
  const avg = results.length ? Math.round(results.reduce((a,r)=>a+(Number(r.score)||0),0)/results.length) : 0;
  return <><div className="welcome-row"><div><div className="eyebrow purple">MONDAY MOTIVATION, EVERY DAY</div><h1>Good to see you, {displayName.split(" ")[0]} <span>✦</span></h1><p>Ready to make progress? Pick a topic and let AI help you understand it.</p></div><button className="primary-btn" onClick={() => setPage("generator")}><Plus size={17}/> Create study material</button></div><div className="hero-banner"><div className="hero-content"><div className="pill light"><Sparkles size={14}/> LEARNING, REIMAGINED</div><h2>Your next learning breakthrough<br/>starts with one topic.</h2><p>Generate structured notes, practice questions and learning resources in minutes.</p><button className="hero-btn" onClick={() => setPage("generator")}>Start learning <ChevronRight size={16}/></button></div><div className="hero-art"><div className="orbit orbit-one"></div><div className="orbit orbit-two"></div><div className="book-illustration"><BookOpen size={74}/><Sparkles className="spark spark-a"/><Sparkles className="spark spark-b"/></div></div></div><div className="stat-grid"><Stat icon={FileText} label="Study sessions" value={history.length} hint="Saved learning activity"/><Stat icon={Bookmark} label="Saved materials" value={saved.length} hint="In your question bank"/><Stat icon={Activity} label="Assessments" value={results.length} hint="Completed evaluations"/><Stat icon={CheckCircle2} label="Average score" value={`${avg}%`} hint="Across saved assessments"/></div><div className="section-heading"><div><h3>Quick access</h3><p>Jump back into your learning tools.</p></div></div><div className="quick-grid"><Quick icon={Sparkles} title="AI Study Generator" desc="Create clear notes and questions." onClick={() => setPage("generator")}/><Quick icon={ClipboardList} title="Practice & Evaluation" desc="Test your understanding." onClick={() => setPage("assessment")}/><Quick icon={AudioLines} title="Audio Learning" desc="Listen to your study notes." onClick={() => setPage("audio")}/><Quick icon={Video} title="Video Learning" desc="Find visual explanations." onClick={() => setPage("videos")}/></div><div className="section-heading"><div><h3>Recent learning activity</h3><p>Your latest generated materials.</p></div><button className="text-btn" onClick={() => setPage("questionbank")}>View saved items <ChevronRight size={15}/></button></div><div className="panel">{history.length ? history.slice(0,5).map(item=><div className="activity-row" key={item.id}><div className="activity-icon"><BookOpen size={18}/></div><div className="activity-info"><b>{item.topic || "Study material"}</b><small>{item.subject} · {item.content_type}</small></div><span className="status-tag">Generated</span></div>) : <Empty icon={BookOpen} title="Your learning activity will appear here" desc="Generate your first study notes to get started."/>}</div></>;
}
function Stat({icon:Icon,label,value,hint}) { return <div className="stat-card"><div className="stat-top"><span>{label}</span><div className="stat-icon"><Icon size={18}/></div></div><strong>{value}</strong><small>{hint}</small></div>; }
function Quick({icon:Icon,title,desc,onClick}) { return <button className="quick-card" onClick={onClick}><div className="quick-icon"><Icon size={20}/></div><div><b>{title}</b><p>{desc}</p></div><ChevronRight size={17} className="quick-arrow"/></button>; }
function Empty({icon:Icon,title,desc}) { return <div className="empty"><div><Icon size={25}/></div><b>{title}</b><p>{desc}</p></div>; }

function Generator({form,setForm,loading,generateNotes,generateQuestions,notes,questions,activeTab,setActiveTab,saveCurrent,downloadNotes,speakNotes,answers,setAnswers,evaluateAnswers,evaluation}) {
  const [subTab,setSubTab] = useState("notes");
  return <><div className="page-intro"><div><div className="eyebrow purple">AI-POWERED CONTENT STUDIO</div><h1>Build your study material</h1><p>Tell us what you're studying. Your AI learning assistant will structure the rest.</p></div></div><div className="generator-layout"><div className="panel input-panel"><div className="panel-title"><div className="title-icon"><Sparkles size={19}/></div><div><h3>Learning details</h3><p>Choose the topic you want to explore.</p></div></div><label>Subject<select value={form.subject} onChange={e=>setForm({...form,subject:e.target.value})}><option value="">Select a subject</option>{starterSubjects.map(s=><option key={s}>{s}</option>)}</select></label><label>Topic<input value={form.topic} onChange={e=>setForm({...form,topic:e.target.value})} placeholder="e.g. Machine Learning"/></label><label>Subtopic <span className="optional">OPTIONAL</span><input value={form.subtopic} onChange={e=>setForm({...form,subtopic:e.target.value})} placeholder="e.g. K-Nearest Neighbours"/></label><div className="field-row"><label>Difficulty<select value={form.level} onChange={e=>setForm({...form,level:e.target.value})}><option>Easy</option><option>Medium</option><option>Hard</option></select></label><label>Question count<select value={form.questionCount} onChange={e=>setForm({...form,questionCount:e.target.value})}>{[5,8,10,15,20].map(n=><option key={n} value={n}>{n} questions</option>)}</select></label></div><div className="generate-actions"><button className="primary-btn full" disabled={loading} onClick={()=>{setSubTab("notes");setActiveTab("notes");generateNotes();}}><Sparkles size={17}/>{loading ? "Generating..." : "Generate study notes"}</button><button className="secondary-btn full" disabled={loading} onClick={()=>{setSubTab("questions");setActiveTab("questions");generateQuestions();}}><Brain size={17}/> Generate questions</button></div><div className="privacy-hint"><ShieldCheck size={15}/> Your learning content is private to your account when signed in.</div></div><div className="panel output-panel"><div className="output-header"><div><div className="eyebrow">YOUR LEARNING OUTPUT</div><h3>Study workspace</h3></div><div className="output-tools"><button className="icon-btn" title="Save" onClick={saveCurrent}><Bookmark size={17}/></button>{notes && <button className="icon-btn" title="Download notes" onClick={downloadNotes}><Download size={17}/></button>}{notes && <button className="icon-btn" title="Listen" onClick={speakNotes}><Volume2 size={17}/></button>}</div></div><div className="tabs"><button className={subTab==="notes"?"selected":""} onClick={()=>{setSubTab("notes");setActiveTab("notes")}}>Study notes</button><button className={subTab==="questions"?"selected":""} onClick={()=>{setSubTab("questions");setActiveTab("questions")}}>Questions & answers</button></div>{loading ? <div className="loading-state"><div className="loader"></div><b>Creating your learning content</b><p>This may take a few moments.</p></div> : subTab==="notes" ? notes ? <div className="markdown-output"><ReactMarkdown>{notes}</ReactMarkdown></div> : <Empty icon={FileText} title="Your study notes will appear here" desc="Choose a subject and topic, then generate your notes."/> : questions.length ? <div className="question-list">{questions.map((q,i)=><div className="question-card" key={i}><div className="question-number">QUESTION {String(i+1).padStart(2,"0")}</div><b>{q.question}</b>{q.options?.length>0 && <div className="option-list">{q.options.map((op,j)=><label key={j}><input type="radio" name={`q${i}`} checked={answers[i]===op} onChange={()=>setAnswers({...answers,[i]:op})}/>{op}</label>)}</div>}<details><summary>Show answer and explanation</summary><p>{q.answer}</p>{q.explanation && <small>{q.explanation}</small>}</details></div>)}<button className="primary-btn" onClick={evaluateAnswers}>Evaluate my answers <ChevronRight size={16}/></button>{evaluation && <div className="evaluation-box"><b>Score: {evaluation.score}/{evaluation.total}</b><p>{evaluation.feedback}</p></div>}</div> : <Empty icon={Brain} title="Your questions will appear here" desc="Generate a fresh set of questions for this topic."/>}</div></div></>;
}

function QuestionBank({saved,search,setSearch}) { return <><div className="page-intro"><div><div className="eyebrow purple">YOUR PERSONAL LIBRARY</div><h1>Question bank</h1><p>Keep your study materials organised and easy to revisit.</p></div></div><div className="panel"><div className="search-box"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search saved materials..."/></div>{saved.length ? saved.map(item=><div className="saved-row" key={item.id}><div className="activity-icon"><Bookmark size={18}/></div><div className="activity-info"><b>{item.title}</b><small>{item.subject} · {item.topic} · {item.content_type}</small></div><span className="status-tag">Saved</span><details className="saved-details"><summary>View</summary><pre>{item.content}</pre></details></div>) : <Empty icon={Bookmark} title="No saved materials yet" desc="Use the save button in the AI Study Generator to build your library."/>}</div></>; }

function Assessment({results,questions,answers,setAnswers,evaluateAnswers,evaluation,loading}) { return <><div className="page-intro"><div><div className="eyebrow purple">CHECK YOUR UNDERSTANDING</div><h1>Practice & evaluation</h1><p>Answer generated questions and receive feedback on your understanding.</p></div></div><div className="panel"><div className="panel-title"><div className="title-icon"><ClipboardList/></div><div><h3>Current practice set</h3><p>{questions.length ? `${questions.length} questions available` : "Generate questions in AI Study Generator first."}</p></div></div>{questions.length ? <><div className="question-list">{questions.map((q,i)=><div className="question-card" key={i}><b>{i+1}. {q.question}</b><textarea rows="3" value={answers[i]||""} onChange={e=>setAnswers({...answers,[i]:e.target.value})} placeholder="Write your answer here..."/></div>)}</div><button className="primary-btn" disabled={loading} onClick={evaluateAnswers}>{loading?"Evaluating...":"Submit for AI evaluation"}</button>{evaluation && <div className="evaluation-box"><b>Score: {evaluation.score}/{evaluation.total}</b><p>{evaluation.feedback}</p>{evaluation.items?.map((it,i)=><p key={i}><b>Q{i+1}:</b> {it.feedback}</p>)}</div>}</> : <Empty icon={ClipboardList} title="No active assessment" desc="Go to AI Study Generator and create a question set."/>}</div><div className="section-heading"><div><h3>Past results</h3><p>Your previous assessment evaluations.</p></div></div><div className="panel">{results.length?results.map(r=><div className="activity-row" key={r.id}><div className="activity-icon"><CheckCircle2/></div><div className="activity-info"><b>{r.topic}</b><small>{r.subject} · {new Date(r.created_at).toLocaleDateString()}</small></div><span className="score-tag">{r.score}/{r.total}</span></div>):<Empty icon={Activity} title="No results yet" desc="Your completed assessments will appear here."/>}</div></>; }

function AudioPage({notes,speakNotes,setPage}) { return <><div className="page-intro"><div><div className="eyebrow purple">LISTEN AND LEARN</div><h1>Audio learning</h1><p>Listen to your generated study notes using your browser's speech feature.</p></div></div><div className="panel audio-panel"><div className="audio-art"><AudioLines size={46}/></div><h3>Turn your notes into audio</h3><p>{notes ? "Your latest generated notes are ready to be read aloud." : "Generate study notes first, then return here to listen."}</p><button className="primary-btn" disabled={!notes} onClick={speakNotes}><PlayCircle size={18}/> Play study notes</button><button className="secondary-btn" onClick={()=>setPage("generator")}>Open study generator</button><small>Audio playback uses the speech voices available in your browser. Keep this page open while listening.</small></div></>; }

function VideoPage({form,setForm}) { const [topic,setTopic]=useState(form.topic); const [subject,setSubject]=useState(form.subject); const q=encodeURIComponent(`${topic || "study"} ${subject || ""} educational lesson`); return <><div className="page-intro"><div><div className="eyebrow purple">VISUAL LEARNING</div><h1>Video learning</h1><p>Find educational video lessons related to your current topic.</p></div></div><div className="panel"><div className="panel-title"><div className="title-icon"><Video/></div><div><h3>Find a video lesson</h3><p>Search for topic-specific learning videos.</p></div></div><div className="field-row"><label>Subject<input value={subject} onChange={e=>setSubject(e.target.value)} placeholder="Subject"/></label><label>Topic<input value={topic} onChange={e=>setTopic(e.target.value)} placeholder="Topic"/></label></div><a className="primary-btn video-search" href={`https://www.youtube.com/results?search_query=${q}`} target="_blank" rel="noreferrer"><Search size={17}/> Search educational videos <ChevronRight size={16}/></a><p className="muted small-note">Videos are opened on YouTube. Review the video title, source and content before relying on it for study.</p></div></>; }

function AdminPage({profile}) { return <><div className="page-intro"><div><div className="eyebrow purple">ADMINISTRATION</div><h1>Admin panel</h1><p>Account and platform administration overview.</p></div></div><div className="panel"><div className="panel-title"><div className="title-icon"><ShieldCheck/></div><div><h3>Administrator access</h3><p>Signed in as {profile?.full_name || "Administrator"}.</p></div></div><div className="alert info">This starter includes role-based admin visibility. Add your admin account ID to the Supabase SQL setup instructions to enable this view. Student data is protected by database policies.</div></div></>; }
function SettingsPage({profile,session}) { return <><div className="page-intro"><div><div className="eyebrow purple">PREFERENCES</div><h1>Settings</h1><p>Account information and workspace configuration.</p></div></div><div className="panel settings-list"><div><small>FULL NAME</small><b>{profile?.full_name || "—"}</b></div><div><small>EMAIL ADDRESS</small><b>{session?.user?.email}</b></div><div><small>ACCOUNT ROLE</small><b>{profile?.role || "student"}</b></div><div><small>USER ID</small><code>{session?.user?.id}</code></div></div></>; }

export default App;
