import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { supabase } from "./supabase";
import "./BenefitNetwork.css";
import categoryFallback from "./benefitCategoryFallback.json";

const tables = {
  categories: "benefit_categories", partners: "benefit_partners", offers: "benefit_offers",
  applications: "benefit_applications", memberships: "benefit_memberships", levels: "benefit_levels",
};

const fields = {
  categories: [["name", "Name", true], ["parent_id", "Parent category", false, "groups"], ["sort_order", "Display order", false, "number"]],
  partners: [["name", "Institution name", true], ["category_id", "Category", true, "categories"], ["city", "City", true], ["address", "Complete address", true], ["phone", "Phone", true, "tel"], ["whatsapp", "WhatsApp", false, "tel"], ["maps_url", "Google Maps URL", false, "url"], ["agreement_date", "Agreement date", false, "date"], ["status", "Status", true, ["draft", "verified", "inactive"]]],
  offers: [["partner_id", "Partner institution", true, "partners"], ["discount", "Discount or special offer", true], ["services", "Services covered", true, "textarea"], ["terms", "Terms and conditions", true, "textarea"], ["starts_on", "Starts on", true, "date"], ["ends_on", "Ends on", false, "date"], ["active", "Offer active", false, "checkbox"]],
  applications: [["institution_name", "Institution or business name", true], ["representative", "Owner or authorized person", true], ["category_id", "Category", true, "categories"], ["address", "Complete address", true], ["phone", "Phone", true, "tel"], ["whatsapp", "WhatsApp", false, "tel"], ["email", "Email", false, "email"], ["website", "Website or social media", false, "url"], ["discount", "Discount offered", true], ["benefits", "Special benefits", true, "textarea"], ["message", "Additional message", false, "textarea"], ["status", "Application status", false, ["pending", "contacted", "approved", "declined"]]],
  memberships: [["donor_name", "Donor name", true], ["level_id", "Membership level", false, "levels"], ["valid_until", "Valid until", true, "date"], ["active", "Membership active", false, "checkbox"]],
  levels: [["name", "Membership level", true], ["eligibility_notes", "Eligibility rules", false, "textarea"], ["active", "Level active", false, "checkbox"]],
};

const names = { categories: "Categories", partners: "Partner institutions", offers: "Offers", applications: "Partner applications", memberships: "Donor cards", levels: "Membership levels" };
const fallbackCategories = categoryFallback.flatMap(([name, ...entries], index) => {
  const id = `group-${index}`;
  return [{ id, name, parent_id: null }, ...entries.map((entry, position) => ({
    id: `${id}-${position}`, name: entry, parent_id: id,
  }))];
});
const publicFallback = { categories: fallbackCategories, partners: [], offers: [] };
const previewTabs = ["Overview", "Partner Institutions", "Become a Partner", "Donor Card Verification"];
const icons = ["✚", "▤", "▣", "♨", "✦", "➜", "●", "⚖", "⌂", "✿", "◆"];
const today = () => new Intl.DateTimeFormat("en-CA", {timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit"}).format(new Date());
const statusOf = (card) => !card.active ? "Inactive" : card.valid_until < today() ? "Expired" : "Active";
const rowName = (row) => row.name || row.institution_name || row.donor_name || row.discount;
const safeUrl = (value) => /^https:\/\//i.test(value || "") ? value : undefined;
const dial = (value) => String(value || "").replace(/[^\d+]/g, "");
const whatsApp = (value) => dial(value).replace(/^0/, "92").replace(/^\+/, "");

function NetworkForm({ columns, row = {}, options, onSave, busy, button, uploadLogo }) {
  return <form className="benefit-form" onSubmit={(event) => {
    event.preventDefault();
    const input = new FormData(event.currentTarget);
    const values = Object.fromEntries(columns.map(([name,, , type]) => {
      if (type === "checkbox") return [name, input.has(name)];
      const raw = String(input.get(name) ?? "").trim();
      const numeric = type === "number" || type in options;
      return [name, raw ? numeric ? Number(raw) : raw : null];
    }));
    onSave(values, input.get("logo"));
  }}>
    {columns.map(([name, label, required, type = "text"]) => {
      const choices = Array.isArray(type) ? type.map((value) => ({ id: value, name: value })) : options[type];
      const value = row[name] ?? (name === "starts_on" ? today() : choices && Array.isArray(type) ? choices[0].id : "");
      return <label key={name}>{label}
        {choices ? <select name={name} required={required} defaultValue={value}>
          {!Array.isArray(type) && <option value="">Select…</option>}
          {choices.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
        </select> : type === "checkbox" ? <input name={name} type="checkbox" defaultChecked={Boolean(value)} />
          : type === "textarea" ? <textarea name={name} required={required} defaultValue={value} maxLength={2000} />
          : <input name={name} type={type} required={required} defaultValue={value} maxLength={300} />}
      </label>;
    })}
    {uploadLogo && <label>Logo (PNG, JPEG or WebP, up to 2 MB)<input name="logo" type="file" accept="image/png,image/jpeg,image/webp" /></label>}
    <button type="submit" disabled={busy}>{busy ? "Saving…" : button}</button>
  </form>;
}

function DonorCard({ card, level }) {
  const [qr, setQr] = useState("");
  const [error, setError] = useState(false);
  useEffect(() => {
    let current = true;
    const url = new URL("/", window.location.origin);
    url.hash = `benefit-card=${card.verification_token}`;
    QRCode.toDataURL(url.href, { margin: 2, width: 208 }).then((value) => { if (current) setQr(value); })
      .catch(() => { if (current) setError(true); });
    return () => { current = false; };
  }, [card.verification_token]);
  return <div className="benefit-print">
    <article className="benefit-donor-card">
      <img className="benefit-card-logo" src="/logo-icon-2026.png" alt="Clean & Green Sangraan" />
      <p>Clean & Green Sangraan</p><h3>Sangraan Donor Benefit Card</h3>
      <strong>{card.donor_name}</strong><p>{card.membership_id}</p>
      <p>{statusOf(card)} · Valid until {card.valid_until}</p>{level && <p>{level}</p>}
      {qr && <img src={qr} width="104" height="104" alt="Card verification QR code" />}
      {error && <p role="alert">Could not generate QR code.</p>}
    </article>
    <button type="button" onClick={() => window.print()}>Print / Save as PDF</button>
  </div>;
}

export default function BenefitNetwork({ publicPage = false }) {
  const initialToken = new URLSearchParams(window.location.hash.slice(1)).get("benefit-card");
  const [liveData, setData] = useState(null);
  const [loadStatus, setLoadStatus] = useState("loading");
  const data = liveData || (publicPage ? publicFallback : null);
  const [panel, setPanel] = useState(publicPage || initialToken ? "preview" : "partners");
  const [tab, setTab] = useState(initialToken ? previewTabs[3] : ({ "#benefit-partners": previewTabs[1], "#benefit-apply": previewTabs[2], "#benefit-verify": previewTabs[3] })[window.location.hash] || previewTabs[0]);
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [city, setCity] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [verification, setVerification] = useState(null);
  const [card, setCard] = useState(null);
  const [logos, setLogos] = useState({});

  async function load() {
    const results = await Promise.all(Object.entries(tables).filter(([name]) => !publicPage || ["categories", "partners", "offers"].includes(name)).map(async ([name, table]) => {
      const columns = publicPage && name === "partners" ? "id,name,category_id,city,address,phone,whatsapp,maps_url,logo_path,status" : "*";
      const result = await supabase.from(table).select(columns).order("id");
      if (result.error) throw result.error;
      return [name, result.data];
    }));
    const next = Object.fromEntries(results);
    setData(next);
    const paths = next.partners.map((partner) => partner.logo_path).filter(Boolean);
    if (paths.length) {
      const result = await supabase.storage.from("benefit-partner-logos").createSignedUrls(paths, 900);
      setLogos(Object.fromEntries((result.data || []).map((logo) => [logo.path, logo.signedUrl])));
    }
  }

  async function verify(value) {
    setVerification(null);
    const match = value.trim();
    const key = /^SG-\d+$/i.test(match) ? "membership_id" : "verification_token";
    if (key === "verification_token" && !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(match)) {
      setNotice("Enter a valid membership ID or scan a card."); return;
    }
    const result = await supabase.rpc("verify_benefit_card", { card_code: key === "membership_id" ? match.toUpperCase() : match.toLowerCase() }).maybeSingle();
    if (result.error) setNotice("The card could not be checked. Check the connection and try again.");
    else if (!result.data) setNotice(key === "membership_id" && publicPage ? "Sign in as an approved partner or scan the QR code." : "No matching card.");
    else { setNotice(""); setVerification(result.data); }
  }

  async function refresh() {
    setLoadStatus("loading");
    try {
      await load();
      setLoadStatus("ready");
    } catch {
      setLoadStatus("failed");
    }
  }

  useEffect(() => {
    refresh();
    const reconnect = () => refresh();
    window.addEventListener("online", reconnect);
    return () => window.removeEventListener("online", reconnect);
  }, [publicPage]);

  useEffect(() => {
    if (initialToken) verify(initialToken);
  }, [initialToken, publicPage]);

  const connectionMessage = loadStatus === "ready" ? null : <div className="benefit-connection" role="status">
    <p>{loadStatus === "loading" ? "Loading live directory…" : "Live data could not load. Check the connection and try again. / تازہ ریکارڈ لوڈ نہیں ہوا۔ دوبارہ کوشش کریں۔"}</p>
    {loadStatus === "failed" && <button type="button" onClick={refresh}>Retry / دوبارہ کوشش کریں</button>}
  </div>;

  if (!data) return connectionMessage;

  const groups = data.categories.filter((item) => item.parent_id === null);
  const categories = data.categories.filter((item) => item.parent_id !== null);
  const options = { groups, categories, partners: data.partners, levels: data.levels || [] };
  const levelName = (record) => (data.levels || []).find((level) => level.id === record.level_id)?.name;
  const visiblePartners = data.partners.filter((item) => {
    const child = categories.find((entry) => entry.id === item.category_id);
    return item.status === "verified" && (!city || item.city === city)
      && (!category || String(child?.id) === category || String(child?.parent_id) === category)
      && item.name.toLowerCase().includes(search.toLowerCase());
  });

  async function save(section, values, logo, id) {
    setBusy(true);
    setNotice("");
    let uploadedLogo;
    let recordSaved = false;
    try {
      if (section === "partners" && logo?.size) {
        uploadedLogo = `${crypto.randomUUID()}/logo`;
        const upload = await supabase.storage.from("benefit-partner-logos").upload(uploadedLogo, logo);
        if (upload.error) throw upload.error;
        values.logo_path = uploadedLogo;
      }
      if (section === "categories" && values.sort_order === null) values.sort_order = 0;
      if (section === "categories" && id && values.parent_id === id) throw new Error("A category cannot be its own parent.");
      const query = supabase.from(tables[section]);
      const result = id ? await query.update(values).eq("id", id).select("id").single()
        : await query.insert(values).select("id").single();
      if (result.error) throw result.error;
      recordSaved = true;
      if (uploadedLogo && editing?.logo_path) {
        await supabase.storage.from("benefit-partner-logos").remove([editing.logo_path]);
      }
      await load();
      setEditing(null);
      setNotice(section === "applications" && !id ? "Application received." : "Saved.");
    } catch (error) {
      if (uploadedLogo && !recordSaved) await supabase.storage.from("benefit-partner-logos").remove([uploadedLogo]);
      setNotice(recordSaved ? "Saved. Reload the page to see the update." : error.message);
    } finally {
      setBusy(false);
    }
  }

  function changePanel(value) {
    setPanel(value); setEditing(null); setCard(null); setNotice("");
  }

  return <section className="benefit-network" aria-label="Sangraan Benefit Network">
    <header className="benefit-intro"><span>سنگراں بینیفٹ نیٹ ورک</span>
      <h2>Sangraan Benefit Network</h2><p>A Community of Care, Support &amp; Special Benefits</p>
      <strong>Your Contribution, Your Community, Your Benefits.</strong>
    </header>
    {!publicPage && <nav className="benefit-nav" aria-label="Benefit Network administration">
      <button type="button" aria-pressed={panel === "preview"} onClick={() => changePanel("preview")}>Private website preview</button>
      {Object.entries(names).map(([value, label]) => <button key={value} type="button" aria-pressed={panel === value} onClick={() => changePanel(value)}>{label}</button>)}
    </nav>}
    {connectionMessage}
    <p role="status">{notice}</p>
    {panel === "preview" ? <>
      <nav className="benefit-nav" aria-label="Preview pages">{previewTabs.map((name) =>
        <button key={name} type="button" aria-pressed={tab === name} onClick={() => { setNotice(""); setTab(name); }}>{name}</button>
      )}</nav>
      {tab === previewTabs[0] && <>
        <h3>A Special Privilege Program for Regular Donors</h3>
        <p>Clean &amp; Green Sangraan is introducing a special benefit program to recognize and appreciate its regular donors and supporters.</p>
        <p>Through this initiative, we aim to establish partnerships with hospitals, educational institutions, medical laboratories, pharmacies, hotels, restaurants, businesses and various service providers.</p>
        <p>Our partner institutions will offer exclusive discounts, reduced fees and special benefits to eligible and verified donors of Clean &amp; Green Sangraan.</p>
        <p>Every eligible donor will receive a unique Sangraan Donor Benefit Card with a QR Code or Barcode for membership verification.</p>
        <p>Our vision is to create a strong community network where donors receive recognition and benefits, partner institutions gain community support, and society moves towards collective welfare and development.</p>
        <div className="benefit-grid">{groups.map((group, index) => <article key={group.id}>
          <button type="button" onClick={() => { setCategory(String(group.id)); setTab(previewTabs[1]); }}><span aria-hidden="true">{icons[index]}</span> {group.name}</button>
          <p>{categories.filter((item) => item.parent_id === group.id).length} subcategories</p>
        </article>)}</div>
      </>}
      {tab === previewTabs[1] && <>
        <h3>Partner Institutions</h3>
        <div className="benefit-form">
          <label>Find an institution<input value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          <label>City<select value={city} onChange={(event) => setCity(event.target.value)}><option value="">All cities</option>{[...new Set(data.partners.filter((item) => item.status === "verified").map((item) => item.city))].sort().map((value) => <option key={value}>{value}</option>)}</select></label>
          <label>Category<select value={category} onChange={(event) => setCategory(event.target.value)}><option value="">All categories</option>{groups.map((group) => <optgroup key={group.id} label={group.name}><option value={group.id}>All {group.name}</option>{categories.filter((item) => item.parent_id === group.id).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</optgroup>)}</select></label>
        </div>
        {liveData && visiblePartners.length === 0 && <p>No verified partners match these filters.</p>}
        <div className="benefit-grid">{visiblePartners.map((partner) => <article key={partner.id}>
          {logos[partner.logo_path] && <img src={logos[partner.logo_path]} width="64" height="64" alt="" />}
          <h4>{partner.name}</h4><strong>Verified Partner</strong>
          <p>{categories.find((item) => item.id === partner.category_id)?.name}</p>
          <p>{partner.address} · {partner.city}</p>
          <div className="benefit-nav"><a href={`tel:${dial(partner.phone)}`}>Call</a>
            {partner.whatsapp && <a href={`https://wa.me/${whatsApp(partner.whatsapp)}`}>WhatsApp</a>}
            {safeUrl(partner.maps_url) && <a href={safeUrl(partner.maps_url)}>Google Maps</a>}
          </div>
          {data.offers.filter((offer) => offer.partner_id === partner.id && offer.active && offer.starts_on <= today() && (!offer.ends_on || offer.ends_on >= today())).map((offer) =>
            <div key={offer.id}><h5>{offer.discount}</h5><p>{offer.services}</p><p>{offer.terms}</p>{offer.ends_on && <p>Valid until {offer.ends_on}</p>}</div>
          )}
        </article>)}</div>
      </>}
      {tab === previewTabs[2] && <><h3>Become a Partner</h3>{publicPage && !liveData ? <p>The form will be available when the live connection returns.</p> : <NetworkForm columns={fields.applications.filter(([name]) => name !== "status")} options={options} onSave={async (values) => {
          if (!publicPage) return save("applications", values);
          setBusy(true);
          try {
            const { error } = await supabase.rpc("submit_benefit_application", { form: values });
            setNotice(error ? (error.message.includes("Failed to fetch") ? "The application could not be sent. Check the connection and try again." : error.message) : "Application received.");
          } finally { setBusy(false); }
        }} busy={busy} button="Submit Application" />}</>}
      {tab === previewTabs[3] && <>
        <h3>Donor Card Verification</h3>
        <form className="benefit-form" onSubmit={(event) => { event.preventDefault(); verify(new FormData(event.currentTarget).get("code")); }}>
          <label>Membership ID<input name="code" placeholder="SG-000001" required /></label><button type="submit">Verify</button>
        </form>
        {publicPage && <details><summary>Approved partner sign-in</summary>
          <form className="benefit-form" onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const { error } = await supabase.auth.signInWithPassword({ email: form.get("email"), password: form.get("password") });
            setNotice(error ? "Could not sign in. Check your email and password." : "Signed in. Enter the membership ID to verify it.");
          }}>
            <label>Email<input name="email" type="email" autoComplete="username" required /></label>
            <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
            <button type="submit">Sign in</button>
          </form>
        </details>}
        {verification && <article className="benefit-result"><strong>{verification.donor_name}</strong><p>{verification.membership_id} · {verification.status}</p><p>Valid until {verification.valid_until}</p>{verification.level && <p>{verification.level}</p>}</article>}
      </>}
    </> : <>
      <h3>{names[panel]}</h3>
      <button type="button" onClick={() => { setEditing({}); setCard(null); }}>Add new</button>
      {editing && <>
        <h4>{editing.id ? "Edit record" : "New record"}</h4>
        <NetworkForm key={`${panel}-${editing.id || "new"}`} columns={fields[panel]} row={editing} options={options}
          onSave={(values, logo) => save(panel, values, logo, editing.id)} busy={busy} button="Save record" uploadLogo={panel === "partners"} />
        <button type="button" disabled={busy} onClick={() => setEditing(null)}>Cancel</button>
      </>}
      {card && <DonorCard key={card.id} card={card} level={levelName(card)} />}
      <div className="benefit-records">{data[panel].map((item) => <div key={item.id}>
        <div><strong>{rowName(item)}</strong>
          <small>{item.membership_id || (item.parent_id ? data.categories.find((entry) => entry.id === item.parent_id)?.name : "")}</small>
          {item.status && <small>{item.status}</small>}
        </div>
        <button type="button" onClick={() => { setEditing(item); setCard(null); }}>Edit</button>
        {panel === "memberships" && <button type="button" onClick={() => { setCard(item); setEditing(null); }}>View card</button>}
      </div>)}</div>
    </>}
  </section>;
}
