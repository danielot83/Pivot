/*
 * shared/core/ai.js
 *
 * What the pages with "Create with AI" share: asking the function of Supabase, and dictating with the microphone.
 * The key is in Supabase, never here (database/functions/exercise-ai.ts), and only the platform account may use it.
 *
 * Offers: pivotAskAi(body, part, texts) → { [part]: the answer } or { problem: text for the person }
 *         pivotDictate({ box, button, lang, status }) with the ids of the page → a function that stops it
 *         pivotCanDictate: false in the browsers that cannot do it (hide the button)
 */

// ============================================================================
// 1. ASKING THE AI
// texts: what to say when the idea is missing ("idea") or is about something else ("topic").
// ============================================================================
async function pivotAskAi(body, part, texts) {
  const why = {
    not_allowed: "Your account can't use this AI button.", key: "The OpenAI key is missing or not right — check it in Supabase.", credit: "There is no credit left in the OpenAI account.",
    busy: "The AI is busy — wait a minute and try again.", model: "The AI model isn't available for this key.", old: "The AI function in Supabase is an older one — copy the new one there.", ...texts,
  }, general = "The AI couldn't write it — try again in a moment.";
  try {
    const { data, error } = await supabaseClient.functions.invoke("exercise-ai", { body });
    if (!error && data && data[part]) return { [part]: data[part] };
    if (!error && data) return { problem: why.old };   // it answered with something else: it does not know this yet
    let code = ""; try { code = (await error.context.json()).error; } catch (e) { /* no answer from the function: general message */ }
    return { problem: why[code] || general };
  } catch (e) { return { problem: general }; }
}

// ============================================================================
// 2. DICTATING
// The browser itself turns the voice into text (some send the sound to their maker, so it says so). PlayPivot keeps no
// sound. The words are added to the text. Browsers stop by themselves after a pause, so it starts again until "Stop",
// a minute of silence or a hidden page.
// ============================================================================
const PivotSpeech = window.SpeechRecognition || window.webkitSpeechRecognition, pivotCanDictate = !!PivotSpeech;

function pivotDictate({ box, button, lang, status }) {
  if (!PivotSpeech) return () => {};
  const SILENCE = 60000, KEY = "pivot_mic_lang", get = (id) => document.getElementById(id), langEl = get(lang), options = [...langEl.options].map((o) => o.value);
  let mic = null, timer = null, wanted = false, lastWords = 0, saved = null;
  const look = (on) => {
    get(button).textContent = on ? "⏹ Stop" : "🎤 Dictate"; get(button).setAttribute("aria-pressed", String(on)); langEl.disabled = on;
    get(status).textContent = on ? "Listening… speak now. Your browser turns the voice into text." : "";
  };
  const stop = () => {
    clearTimeout(timer);
    if (mic) { const m = mic; mic = null; m.onresult = m.onend = m.onerror = null; try { m.abort(); } catch (e) { /* already stopped */ } look(false); }
  };
  try { saved = localStorage.getItem(KEY); } catch (e) { /* blocked: the language of the page */ }
  langEl.value = options.includes(saved) ? saved : options.find((o) => o.startsWith(document.documentElement.lang)) || options[0];
  langEl.addEventListener("change", () => { try { localStorage.setItem(KEY, langEl.value); } catch (e) { /* only for this time */ } });
  const failed = "The browser couldn't turn the voice into text — try again, or type it.";
  const listen = () => {
    const text = get(box), before = text.value.trim(), m = new PivotSpeech();
    m.lang = langEl.value; m.continuous = true; m.interimResults = true;
    m.onresult = (e) => { lastWords = Date.now(); text.value = [before, [...e.results].map((r) => r[0].transcript.trim()).join(" ")].filter(Boolean).join(" ").slice(0, text.maxLength); };
    m.onend = () => {
      if (wanted && !document.hidden && Date.now() - lastWords < SILENCE) { timer = setTimeout(listen, 300); return; }
      mic = null; look(false);
    };
    m.onerror = (e) => {
      if (e.error === "aborted" || e.error === "no-speech") return;   // a pause: onend decides if it goes on
      wanted = false;
      showMessage(e.error === "not-allowed" || e.error === "service-not-allowed" ? "The browser doesn't let PlayPivot use the microphone — allow it next to the page address." : e.error === "audio-capture" ? "No microphone was found." : failed, "error");
    };
    try { m.start(); mic = m; look(true); }
    catch (e) { mic = null; look(false); showMessage(failed, "error"); }
  };
  get(button).addEventListener("click", () => {
    if (mic) {   // the last words still arrive before onend; between two starts there is nothing to wait for
      wanted = false; clearTimeout(timer);
      const m = mic; try { m.stop(); } catch (e) { /* already stopped */ }
      setTimeout(() => { if (mic === m) stop(); }, 1500);
      return;
    }
    wanted = true; lastWords = Date.now(); listen();
  });
  return stop;
}
