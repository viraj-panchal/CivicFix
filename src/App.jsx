import React, {useEffect, useState, useId, cloneElement} from 'react';
import './App.css';

const categories = ['Roads', 'Electricity', 'Sanitation', 'Water Supply'];
const statuses = ['Pending', 'In Progress', 'Resolved'];
const ratingLabels = ['Very poor', 'Poor', 'Average', 'Good', 'Excellent'];
const steps = [
  ['Report a local issue', 'Choose a category, describe the problem and add a photo if you have one.'],
  ['Follow the progress', 'Save your complaint ID to find the report and check its status.'],
  ['Give feedback', 'Share how the issue was handled once your complaint is resolved.'],
];
const examples = ['Potholes, broken paving and damaged signs', 'Streetlights and public lighting', 'Missed collections and litter', 'Leaks and damaged public taps'];
const go = route => { window.location.hash = route; };
const routeNow = () => window.location.hash.slice(1) || 'home';
const values = form => Object.fromEntries(new FormData(form));
async function request(payload) {
  const response = await fetch('/api/civic', payload ? {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)
  } : {});
  const data = await response.json();
  if (!response.ok) throw Error(data.error || 'Please try again.');
  return data;
}
function Field({label, children}) {
  const id = useId();
  return <div className="field"><label htmlFor={id}>{label}</label>{cloneElement(children,{id})}</div>;
}
function Home() {
  return <>
    <section className="hero"><div className="hero-copy">
      <span className="kicker">Neighbourhood services</span>
      <h1>A better city starts on <em>your street.</em></h1>
      <p>Spotted a pothole, a broken streetlight or a missed collection? Report it here and follow the repair.</p>
      <div className="actions"><a className="button primary" href="#report">Report an issue</a><a className="text-link" href="#dashboard">Track my reports</a></div>
    </div><div className="city-photo" role="img" aria-label="City buildings lit up at dusk"/></section>
    <section className="services"><h2>What needs attention?</h2><div className="service-grid">{categories.map((c,i)=><a key={c} href={'#report/'+encodeURIComponent(c)}><span className="service-icon" aria-hidden="true">{['▤', 'ϟ', '♻', '◈'][i]}</span><h3>{c}</h3><p>{examples[i]}</p></a>)}</div></section>
    <section className="guide" aria-labelledby="guide-title">
      <h2 id="guide-title">How CivicFix works</h2>
      <ol>{steps.map(([title, description]) => <li key={title}><h3>{title}</h3><p>{description}</p></li>)}</ol>
    </section>
  </>;
}
function Auth({register, staff, destination, run, busy}) {
  const [role, setRole] = useState(staff ? 'admin' : 'citizen');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const admin = !register && role === 'admin';
  const reporting = destination.startsWith('report');
  const rules = [
    [password.length >= 8, 'At least 8 characters'],
    [/[A-Z]/.test(password), 'At least one capital letter (A–Z)'],
    [/[^a-zA-Z0-9\s]/.test(password), 'At least one special character (e.g. @, #, !)'],
  ];
  const heading = admin ? 'Administrator sign in' : register ? 'Create an account' : reporting ? 'Sign in to report an issue' : 'Sign in to CivicFix';
  async function submit(e) {
    e.preventDefault();
    const data = values(e.currentTarget);
    await run(async () => {
      if (register && !rules.every(([valid]) => valid)) throw Error('Password must meet all three requirements.');
      await request({...data,email:email.toLowerCase(),action:admin?'admin-login':register?'register':'login'});
    },admin?'admin':destination.startsWith('admin')?'dashboard':destination);
  }
  return <section className="sheet"><h1>{heading}</h1><p>{admin ? 'Sign in to review and manage municipal complaints.' : reporting ? 'Continue to your report after signing in.' : 'Use your account to follow local issues.'}</p>
    {!register && <div className="login-roles" role="group" aria-label="Login as">{['citizen','admin'].map(value => <button key={value} type="button" className={role===value?'':'quiet'} aria-pressed={role===value} disabled={busy} onClick={()=>{setRole(value);setEmail('');setPassword('');}}>{value==='citizen'?'Citizen':'Admin'}</button>)}</div>}
    <form onSubmit={submit}>{register && <Field label="Full name"><input name="name" autoComplete="name" maxLength="100" required/></Field>}
    <Field label="Email address"><input type="email" name="email" autoComplete="username" autoCapitalize="none" spellCheck={false} value={email} onChange={e=>setEmail(e.target.value.toLowerCase())} maxLength="254" required/></Field>
    <Field label="Password"><input name="password" type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength={register?8:1} maxLength="256" autoComplete={register?'new-password':'current-password'} aria-describedby={register?'password-rules':undefined} required/></Field>
    {register && <ul id="password-rules" className="password-rules">{rules.map(([valid,label])=><li key={label} className={valid?'met':''}>{valid?'✓':'○'} {label}</li>)}</ul>}
    <button disabled={busy}>{register?'Create account':admin?'Sign in as admin':'Sign in as citizen'}</button></form>
    {!register && <a className="forgot-link" href={'#forgot-password/'+(admin?'admin':'citizen')}>Forgot password?</a>}
    {!admin && <a href={'#'+(register?'login':'register')+'/'+(destination.startsWith('admin')?'dashboard':destination)}>{register?'Already registered? Sign in':'New here? Create an account'}</a>}</section>;
}
function ForgotPassword({staff}) {
  const [email,setEmail] = useState('');
  const [stage,setStage] = useState('email');
  const [otp,setOtp] = useState('');
  const [token,setToken] = useState('');
  const [password,setPassword] = useState('');
  const [confirm,setConfirm] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [cooldown,setCooldown] = useState(0);
  const rules = [[password.length>=8,'At least 8 characters'],[/[A-Z]/.test(password),'At least one capital letter'],[/[^a-zA-Z0-9\s]/.test(password),'At least one special character']];
  useEffect(()=>{if(!cooldown)return;const timer=setTimeout(()=>setCooldown(n=>Math.max(0,n-1)),1000);return()=>clearTimeout(timer);},[cooldown]);
  async function perform(task) {
    setBusy(true);setError('');setNotice('');
    try {await task();} catch(e){setError(e.message);} finally {setBusy(false);}
  }
  function sendCode(e) {
    e?.preventDefault();
    return perform(async()=>{const normalized=email.trim().toLowerCase();const result=await request({action:'reset-send',email:normalized});setEmail(normalized);setOtp('');setStage('otp');setCooldown(60);setNotice(result.message);});
  }
  function verify(e) {
    e.preventDefault();return perform(async()=>{const result=await request({action:'reset-verify',email,otp});setToken(result.token);setOtp('');setStage('password');setNotice('Email verified. Create a new password.');});
  }
  function reset(e) {
    e.preventDefault();return perform(async()=>{if(!rules.every(([ok])=>ok))throw Error('Password must meet all three requirements.');if(password!==confirm)throw Error('Passwords do not match.');const result=await request({action:'reset-password',email,token,password});setToken('');setPassword('');setConfirm('');setStage('done');setNotice(result.message);});
  }
  function editEmail(){setStage('email');setOtp('');setToken('');setPassword('');setConfirm('');setCooldown(0);setError('');setNotice('');}
  return <section className="sheet reset-sheet"><span className="kicker">Account recovery</span><h1>{stage==='done'?'Password updated':'Forgot password?'}</h1><p>{stage==='email'?'Enter the email registered with your CivicFix account.':stage==='otp'?'Enter the six-digit code from your email.':stage==='password'?'Choose a new secure password.':'You can now sign in with your new password.'}</p>
    {error && <p className="message error" role="alert">{error}</p>}{notice && <p className="message" role="status">{notice}</p>}
    {stage!=='done' && <form onSubmit={stage==='email'?sendCode:stage==='otp'?verify:reset}>
      <Field label="Email address"><input type="email" value={email} onChange={e=>setEmail(e.target.value.toLowerCase())} readOnly={stage!=='email'} autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={254} required/></Field>
      {stage!=='email' && <button type="button" className="quiet" disabled={busy} onClick={editEmail}>Edit email</button>}
      {stage==='email' && <button disabled={busy}>{busy?'Sending…':'Send OTP'}</button>}
      {stage==='otp' && <><Field label="6-digit OTP"><input className="otp-input" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={otp} onChange={e=>setOtp(e.target.value.replace(/[^0-9]/g,'').slice(0,6))} placeholder="000000" required/></Field><button disabled={busy||otp.length!==6}>{busy?'Verifying…':'Verify OTP'}</button><button type="button" className="quiet" disabled={busy||cooldown>0} onClick={sendCode}>{cooldown>0?`Resend OTP in ${cooldown}s`:'Resend OTP'}</button><small>Code expires in 10 minutes. Check your spam folder if needed.</small></>}
      {stage==='password' && <><Field label="New password"><input type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} minLength={8} maxLength={256} required/></Field><ul className="password-rules">{rules.map(([ok,label])=><li key={label} className={ok?'met':''}>{ok?'✓':'○'} {label}</li>)}</ul><Field label="Confirm new password"><input type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} minLength={8} maxLength={256} required/></Field><button disabled={busy}>{busy?'Saving…':'Reset password'}</button></>}
    </form>}
    <a className={stage==='done'?'button':'forgot-link'} href={staff?'#admin-login':'#login'}>Back to sign in</a>
  </section>;
}
function ReportForm({category, run, busy}) {
  const [preview, setPreview] = useState(null);
  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  function previewPhoto(event) {
    const file = event.target.files[0];
    const supported = file && file.size <= 1048576 && ['image/jpeg', 'image/png', 'image/webp'].includes(file.type);
    setPreview(supported ? URL.createObjectURL(file) : null);
  }
  async function submit(e) {
    e.preventDefault();
    const {image:file,...fields} = values(e.currentTarget);
    await run(async () => {
      let image = null;
      if (file.size) {
        if (file.size > 1048576 || !['image/jpeg','image/png','image/webp'].includes(file.type)) throw Error('Choose a JPG, PNG or WebP photo under 1 MB.');
        image = await new Promise((resolve,reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(Error('The photo could not be read.'));
          reader.readAsDataURL(file);
        });
      }
      const {id} = await request({...fields, action:'report', image});
      return 'Complaint submitted. Your ID is ' + id + '.';
    }, 'dashboard');
  }
  return <section className="sheet wide"><a href="#dashboard">My reports</a><h1>Report an issue</h1><p>Tell us what happened and where to find it.</p><form onSubmit={submit}>
    <Field label="Issue title"><input name="title" placeholder="e.g. Broken streetlight outside the library" maxLength="120" required/></Field>
    <Field label="Category"><select name="category" defaultValue={categories.includes(category)?category:''} required><option value="" disabled>Choose a category</option>{categories.map(c=><option key={c}>{c}</option>)}</select></Field>
    <Field label="Street or nearby landmark"><input name="location" maxLength="200" required/></Field>
    <Field label="Description"><textarea name="description" rows="4" maxLength="2000" required/></Field>
    <Field label="Photo (optional, JPG, PNG or WebP up to 1 MB)"><input name="image" type="file" accept="image/jpeg,image/png,image/webp" onChange={previewPhoto}/></Field>
    {preview && <img className="photo-preview" src={preview} alt="Preview of the photo to submit"/>}
    <button disabled={busy}>Submit report</button></form></section>;
}
function ReportCard({r, admin, run, busy}) {
  const [confirm,setConfirm] = useState(false);
  const update = data => run(async () => { await request({...data,id:r.id}); setConfirm(false); return data.action === 'delete' ? 'Complaint deleted.' : data.action === 'status' ? 'Complaint status updated.' : 'Thank you for your feedback.'; });
  function feedback(e) {
    e.preventDefault();
    const data = values(e.currentTarget);
    update({...data,action:'feedback',rating:Number(data.rating)});
  }
  return <article className="report-card"><div className="row"><small>{r.category} · {r.created.slice(0,10)}</small><span className={'pill s'+statuses.indexOf(r.status)}>{r.status}</span></div>
    <h3>{r.title}</h3><strong>{r.location}</strong><p>{r.description}</p><small className="reference">Complaint ID · {r.id}</small>
    {!!admin && <p>Reported by {r.userName} ({r.userEmail})</p>}
    {!!r.hasImage && <img loading="lazy" src={'/api/civic?photo='+encodeURIComponent(r.id)} alt={'Attached photo for '+r.title}/>}
    {!admin && <ol className="timeline" aria-label="Report progress">{['Submitted','In progress','Resolved'].map((s,i)=><li key={s} className={i<=statuses.indexOf(r.status)?'done':''} aria-current={i===statuses.indexOf(r.status)?'step':undefined}>{s}</li>)}</ol>}
    <div className="actions report-actions">{!!admin && <Field label="Update status"><select disabled={busy} value={r.status} onChange={e=>update({action:'status',status:e.target.value})}>{statuses.map(s=><option key={s}>{s}</option>)}</select></Field>}
    {confirm ? <><button className="danger" disabled={busy} onClick={()=>update({action:'delete'})}>Confirm deletion</button><button className="quiet" onClick={()=>setConfirm(false)}>Cancel</button></> : <button className="danger" disabled={busy} onClick={()=>setConfirm(true)}>Delete complaint</button>}</div>
    {r.rating ? <div className="review"><strong>{admin ? 'Citizen feedback' : 'Your feedback'} · {r.rating}/5</strong><div className="stars" aria-label={`${r.rating} out of 5 stars`}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</div><p>{r.feedback}</p><small>Submitted: {r.feedbackDate?.slice(0,10)}</small></div> : !admin && r.status==='Resolved' && <form className="feedback-form" onSubmit={feedback}><h4>Rate your experience</h4><p>How satisfied are you with the resolution?</p><Field label="Rating"><select name="rating" defaultValue="" required><option value="" disabled>Select a rating</option>{[1,2,3,4,5].map(n=><option key={n} value={n}>{'★'.repeat(n)}{'☆'.repeat(5-n)} – {ratingLabels[n-1]}</option>)}</select></Field><Field label="Your feedback"><textarea name="feedback" rows="3" placeholder="Tell us about your experience…" maxLength="1000" required/></Field><button disabled={busy}>Submit feedback</button></form>}
  </article>;
}
function CategoryChart({reports}) {
  return <section className="analytics" aria-labelledby="analytics-title">
    <h2 id="analytics-title">Complaints by category</h2>
    <div className="category-chart">
      {categories.map(category => {
        const count = reports.filter(report => report.category === category).length;
        return <div key={category}>
          <div className="row"><span>{category}</span><strong>{count}</strong></div>
          <meter min={0} max={Math.max(reports.length, 1)} value={count} aria-label={category}/>
        </div>;
      })}
    </div>
  </section>;
}

function Dashboard({user, reports, run, busy}) {
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const admin = Boolean(user.admin);
  const filtered = reports.filter(report =>
    (!status || report.status === status) &&
    (!category || report.category === category) &&
    [report.id, report.title, report.location, report.category, report.userName, report.userEmail]
      .some(value => value?.toLowerCase().includes(query))
  );

  function search(event) {
    event.preventDefault();
    setQuery(draft.trim().toLowerCase());
  }

  function clearFilters() {
    setDraft('');
    setQuery('');
    setStatus('');
    setCategory('');
  }

  return <section className="workspace">
    <div className="row workspace-heading">
      <div>
        <span className="kicker">{admin ? 'Municipal staff' : 'Citizen portal'}</span>
        <h1>{admin ? 'Admin Dashboard' : 'Citizen Dashboard'}</h1>
        <p>Welcome, {user.name}.</p>
      </div>
      <div className="actions">
        <button className="quiet" disabled={busy} onClick={() => run()}>Refresh reports</button>
        {admin && <button className="logout-btn" disabled={busy} onClick={()=>run(()=>request({action:'logout'}),'home')}>Log out</button>}
        {!admin && <a href="#report" className="button primary">Report an issue</a>}
      </div>
    </div>
    {!admin && <section className="profile-panel"><span className="avatar" aria-hidden="true">{user.name.slice(0,1).toUpperCase()}</span><div><strong>{user.name}</strong><p>{user.email}</p><small>Citizen account</small></div><button className="logout-btn" disabled={busy} onClick={()=>run(()=>request({action:'logout'}),'home')}>Log out</button></section>}
    <div className="metrics">
      {['Total complaints', ...statuses].map((label, index) => <div key={label}>
        <small>{label}</small>
        <strong>{index ? reports.filter(report => report.status === label).length : reports.length}</strong>
      </div>)}
    </div>
    {admin && <><h2 className="section-heading">Complaint Analytics</h2><CategoryChart reports={reports}/><section className="rating-summary"><strong>Citizen satisfaction</strong><span>{reports.some(r=>r.rating) ? (reports.reduce((sum,r)=>sum+(r.rating||0),0)/reports.filter(r=>r.rating).length).toFixed(1)+' / 5 ★' : 'No ratings yet'}</span><small>{reports.filter(r=>r.rating).length} reviews</small></section></>}
    <div className="row list-heading"><h2>{admin ? 'All Citizen Complaints' : 'My Complaints'}</h2><small>Automatically refreshes every 5 seconds</small></div>
    <form className="filters" onSubmit={search} aria-label="Find a complaint">
      <Field label="Search complaints"><input type="search" placeholder="Complaint ID, title or citizen name" value={draft} onChange={event => {
        setDraft(event.target.value);
        if (!event.target.value) setQuery('');
      }}/></Field>
      <Field label="Status"><select value={status} onChange={event => setStatus(event.target.value)}>
        <option value="">All statuses</option>
        {statuses.map(value => <option key={value}>{value}</option>)}
      </select></Field>
      <Field label="Category"><select value={category} onChange={event => setCategory(event.target.value)}>
        <option value="">All categories</option>
        {categories.map(value => <option key={value}>{value}</option>)}
      </select></Field>
      <button type="submit">Search</button><button type="button" className="quiet" onClick={clearFilters}>Clear search</button>
    </form>
    <p className="result-count" role="status">{filtered.length} of {reports.length} complaints</p>
    {filtered.length ? filtered.map(report => <ReportCard key={report.id} r={report} admin={admin} run={run} busy={busy}/>) :
      <div className="empty">
        <h3>{reports.length ? 'No matching complaints' : 'No complaints yet'}</h3>
        {reports.length ? <button onClick={clearFilters}>Clear filters</button> : !admin && <a href="#report">Create a complaint</a>}
      </div>}
  </section>;
}
export default function App() {
  const [route,setRoute] = useState(routeNow);
  const [state,setState] = useState(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  useEffect(()=>{
    const change = ()=>{setRoute(routeNow());setError('');window.scrollTo(0,0);};
    window.addEventListener('hashchange',change);
    request().then(setState).catch(()=>setError('Could not load your session. Refresh to retry.'));
    return ()=>window.removeEventListener('hashchange',change);
  },[]);
  const activeUserId = state?.user?.id;
  useEffect(() => {
    if (!activeUserId || busy) return;
    let cancelled = false, refreshing = false;
    async function refresh() {
      if (refreshing || document.hidden) return;
      refreshing = true;
      try {
        const latest = await request();
        if (!cancelled) setState(current => current?.user?.id === activeUserId ? latest : current);
      } catch { /* Retain the last successful snapshot; retry on next poll. */ }
      finally { refreshing = false; }
    }
    const timer = setInterval(refresh, 5000);
    window.addEventListener('focus', refresh);
    return () => { cancelled = true; clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, [activeUserId, busy]);
  async function run(task,next,message='') {
    setBusy(true);setError('');setNotice('');
    try {
      const result = await task?.();
      try { setState(await request()); } catch { if (next) setState(null); throw Error(task ? 'Your change was saved. Refresh to load the latest information.' : 'Could not refresh the workspace. Please try again.'); }
      if (next) go(next);
      setNotice(typeof result === 'string' ? result : message);
    } catch (err) {setError(err.message);}
    finally {setBusy(false);}
  }
  const [part,...rest] = route.split('/');
  const dest = ['report','dashboard'].includes(rest[0]) ? rest.join('/') : 'dashboard';
  const user = state?.user;
  const staffRoute = ['admin', 'admin-login'].includes(part);
  const privateRoute = ['report','dashboard'].includes(part);
  let category = '';
  try {category = decodeURIComponent(rest[0]||'');} catch { /* Unknown category. */ }
  let content;
  if (part==='forgot-password') content=<ForgotPassword key={route} staff={rest[0]==='admin'}/>;
  else if ((staffRoute || privateRoute || ['login','register'].includes(part)) && !state) content=<p className="sheet">{error?'Session unavailable.':'Loading your workspace…'}</p>;
  else if (staffRoute && !user?.admin) content=<Auth key={route} staff destination="admin" run={run} busy={busy}/>;
  else if ((!user && privateRoute) || (['login','register'].includes(part) && !user)) content=<Auth key={route} register={part==='register'} destination={privateRoute?route:dest} run={run} busy={busy}/>;
  else if (part==='report' && !user?.admin) content=<ReportForm category={category} run={run} busy={busy}/>;
  else if (user && ['dashboard','login','register','admin','admin-login','report'].includes(part)) content=<Dashboard key={user.id} user={user} reports={state.reports} run={run} busy={busy}/>;
  else content=<Home/>;
  return <><a href="#main" className="skip" onClick={e=>{e.preventDefault();document.getElementById('main').focus();}}>Skip to content</a>
    <header><nav><a className="brand" href="#home"><span className="mark" aria-hidden="true">▥</span>CivicFix</a><div className="actions">{user?<><a href={user.admin ? "#admin" : "#dashboard"}>Workspace</a><button className="nav-btn logout-btn" disabled={busy} onClick={()=>run(()=>request({action:'logout'}),'home')}>Sign out</button></>:<><a href="#login">Sign in</a><a className="button nav-btn" href="#register">Create account</a></>}</div></nav></header>
    <main id="main" tabIndex="-1">{error && <p className="message error" role="alert">{error}</p>}{notice && <p className="message" role="status">{notice}</p>}{content}</main>
    <footer><strong>CivicFix</strong><span>Neighbourhood services</span><a href="#admin-login">Admin sign in</a></footer></>;
}
