"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import Install, { useOffline } from "@/components/Install";
import Leave, { useInApp } from "@/components/Leave";
import { arrivalLine, questions } from "@/data/quiz";
import { Ambience } from "@/lib/ambience";
import { closeDialog, guardDialog, openDialog } from "@/lib/dialog";
import { groundColourFor, Land, paintGrain, SHADE } from "@/lib/land";
import { decodeAnswers, getNatureResult } from "@/lib/personality";
import { soundsFor } from "@/lib/sounds";
import { addressFor, codeIn, isVisit, lingerFor, offlineWorldIn, phaseFor, placeFrom, type Phase, type Place } from "@/lib/steps";
import { th } from "@/lib/thai";
import type { NatureResult } from "@/types/quiz";

type Props = { shared?: { result: NatureResult; code: string | null } };

const SAVED = "innerlands.world";
const ROUNDS = 6;
const REST_LINES = [
  "หายใจเข้า|หายใจออก",
  "หายใจเข้า|ปล่อยไหล่ลง",
  "หายใจเข้า|คลายคิ้ว คลายมือ",
  "หายใจเข้า|ตอนนี้ยังไม่ต้องทำอะไร",
  "หายใจเข้า|คุณทำดีที่สุดของวันนี้แล้ว",
  "หายใจเข้า|ขอบคุณที่แวะมาพักนะ"
].map((pair) => pair.split("|"));

const here = () => placeFrom(history.state);
/** Adds a step for the phone's back button. Only our own fields go in, so Next still follows the address. */
const push = (more: Omit<Place, "at">, address?: string) =>
  history.pushState({ at: here().at + 1, ...more }, "", address);
/** Steps back once, however many taps arrive before the browser gets there. */
let leaving = false;
const stepBack = () => {
  if (leaving) return;
  leaving = true;
  history.back();
};
const load = () => {
  try {
    const code = localStorage.getItem(SAVED);
    return decodeAnswers(code)?.length === 5 ? code : null;
  } catch {
    return null;
  }
};
// Keep a failed write in this tab's memory through client-side visits to /about.
// Only browser event handlers write it. A full reload starts with storage alone.
let temporary: { code: string; previous: string | null } | null = null;
const clearTemporary = (event?: StorageEvent) => {
  if (event && event.key !== SAVED && event.key !== null) return;
  temporary = null;
  removeEventListener("storage", clearTemporary);
};
const save = (code: string) => {
  clearTemporary();
  try {
    localStorage.setItem(SAVED, code);
  } catch {
    temporary = { code, previous: load() };
    // Journey may be unmounted when another tab clears or replaces the world.
    addEventListener("storage", clearTemporary);
  }
};
const latestWorld = () => {
  const stored = load();
  // A click or a return from another page can precede the storage event.
  if (temporary && temporary.previous !== stored) clearTemporary();
  const code = temporary?.code ?? stored;
  return code ? { code, temporary: !!temporary } : null;
};

/** Tells the server that something happened, as a number only. `once` keeps it to one per browser tab. */
const tell = (what: string, once = true) => {
  try {
    if (once && sessionStorage.getItem(`told.${what}`)) return;
    if (once) sessionStorage.setItem(`told.${what}`, "1");
  } catch {
    return;
  }
  void fetch(`/api/count?what=${what}`, { method: "POST", keepalive: true }).catch(() => {});
};

/** Breaks lines only between phrases, never inside one. */
const parts = (text: string) => th(text).split(" ");
const turn = (n: number) => ({ "--n": n }) as CSSProperties;
/** Breaks lines only between phrases, never inside one. With `from`, each phrase arrives in its turn. */
const Phrases = ({ children, from }: { children: string; from?: number }) =>
  parts(children).map((phrase, index) => (
    <span key={index} className="phrase" style={from === undefined ? undefined : turn(from + index)}>
      {phrase}{" "}
    </span>
  ));

export default function Journey({ shared }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const main = useRef<HTMLElement>(null);
  const [phase, setPhase] = useState<Phase>(shared ? "result" : "intro");
  const [code, setCode] = useState<string | null>(shared?.code ?? null);
  const [saved, setSaved] = useState<ReturnType<typeof latestWorld>>(null);
  const refreshSaved = useCallback(() => {
    const latest = latestWorld();
    setSaved(latest);
    return latest?.code ?? null;
  }, []);
  // A world that came in a link is a visit: shown as someone else's, and never kept as the visitor's own.
  const [visit, setVisit] = useState(Boolean(shared));
  const [linkedWorld, setLinkedWorld] = useState(shared?.result);
  // The words of a world arrive slowly once: at the end of the walk, or when a friend's link is first opened.
  const [slow, setSlow] = useState(Boolean(shared));
  // Whether the long reading is unfolded: kept here, so it is as it was left after a rest.
  const [reading, setReading] = useState(false);

  const step = `${phase}${code}`;
  const firstStep = useRef(step);

  const answers = decodeAnswers(code) ?? [];
  const finished = phase === "arrive" || phase === "result" || phase === "rest";
  const result = linkedWorld ?? (answers.length === 5 ? getNatureResult(answers) : null);
  const ids = linkedWorld && !answers.length ? ["shelter-cabin"] : answers.map((answer) => answer.id);
  const world = finished ? result?.id : undefined;
  const land = useLand(canvas, main, ids, world, phase);
  const sound = useAmbience(ids, world);
  useOffline();

  // Every step lives in the address and the history, so refresh and the phone's own back button both work.
  // Read before the first paint, so a refresh in the middle of the walk never shows the opening screen.
  useLayoutEffect(() => {
    const read = () => {
      leaving = false;
      const place = here();
      const resting = place.rest;
      const link = shared ?? offlineWorldIn(location.search);
      setLinkedWorld(link?.result);
      if (link) {
        setVisit(true);
        setCode(link.code);
        return setPhase(resting ? "rest" : "result");
      }
      const now = codeIn(location.search);
      const kept = refreshSaved();
      const visiting = isVisit(location.search, place, kept);
      // Decide once for this entry. A different tab can change the saved walk while we rest.
      if (now?.length === 5 && place.mine === undefined) history.replaceState({ ...history.state, mine: !visiting }, "");
      setCode(now);
      setPhase(phaseFor(now, resting));
      setVisit(visiting);
    };
    read();
    delete document.documentElement.dataset.wait;
    // Coming back to a world with the back button, everything is simply there.
    const back = () => (setSlow(false), read());
    addEventListener("popstate", back);
    return () => removeEventListener("popstate", back);
  }, [shared, refreshSaved]);

  // Another tab may have finished a walk while this one was open or asleep.
  // Update the home button only. The world on screen and its history belong to this tab.
  useEffect(() => {
    const changed = (event: StorageEvent) => {
      if (event.key !== SAVED && event.key !== null) return;
      clearTemporary();
      refreshSaved();
    };
    const resume = () => {
      if (document.visibilityState === "visible") refreshSaved();
    };
    addEventListener("storage", changed);
    addEventListener("pageshow", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      removeEventListener("storage", changed);
      removeEventListener("pageshow", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [refreshSaved]);

  const go = useCallback((next: string | null, then: Phase = phaseFor(next)) => {
    push({ mine: true }, addressFor(next));
    setCode(next);
    setPhase(then);
    setVisit(false);
    setSlow(false);
  }, []);

  const goBack = () => {
    if (here().at) return history.back();
    const previous = code ? code.slice(0, -1) : null;
    history.replaceState({ at: 0 }, "", addressFor(previous));
    setCode(previous);
    setPhase(phaseFor(previous));
  };

  // Only a world the visitor walked to here is kept, so opening a friend's link never replaces their own.
  const answer = (index: number) => {
    const next = `${code}${index}`;
    if (next.length === 5) {
      setReading(false);
      save(next);
      refreshSaved();
      tell("world", false);
    }
    go(next, "reply");
  };

  const advance = useCallback(() => {
    if (phase === "reply") setPhase(code?.length === 5 ? "arrive" : "ask");
    if (phase === "arrive") (setSlow(true), setPhase("result"));
  }, [phase, code]);

  // Resting is a step of its own, so the phone's back button returns to the world and not to a question.
  const rest = () => {
    push({ mine: here().mine, rest: true });
    setSlow(false);
    setPhase("rest");
  };
  const leaveRest = useCallback(() => (here().rest ? stepBack() : setPhase("result")), []);

  useEffect(() => tell("open"), []);

  useEffect(() => {
    window.scrollTo(0, 0);
    // On reload or Forward the restored sheet already owns the keyboard.
    if (!here().sheet) main.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  }, [phase, code]);

  const soundButton = (
    <span className="sound">
      <button className="quiet" onClick={sound.toggle}>
        {sound.on ? "ปิดเสียง" : "เปิดเสียงธรรมชาติ"}
      </button>
      <span className="note" role="status">
        {sound.failed && "เปิดเสียงไม่ได้ ลองแตะอีกครั้งนะ"}
      </span>
    </span>
  );
  const question = questions[answers.length];
  // At the journey's end the words arrive phrase by phrase: the world's name, its line, then the comfort. All within about four seconds.
  const comfortAt = result ? 4 + parts(result.quote).length : 0;
  const turns = result ? comfortAt + parts(result.comfort).length : 0;
  const fresh = slow && phase === "result";
  // A world opened from a QR code, a search or the list: nobody walked here, so nothing is said about "you".
  const passing = visit && !code;
  // A named /result page can return through the router. On / itself, dropping the query must restart the walk.
  const HomeLink = shared ? Link : "a";
  const pace = fresh && result ? ({ "--end": turns, "--step": `${Math.min(0.42, 2.8 / turns).toFixed(3)}s` } as CSSProperties) : undefined;

  return (
    <>
      <canvas ref={canvas} className="land" aria-hidden="true" />
      <main ref={main} key={step} className={step === firstStep.current ? undefined : "fade"} style={pace}>
        {phase === "intro" && (
          <>
            <h1 className="name" tabIndex={-1}>
              โลกข้างใน
            </h1>
            <p className="sub">
              <Phrases>เดินเล่นห้าก้าว แล้วพบว่าข้างในคุณเป็นโลกแบบไหน</Phrases>
            </p>
            <div className="foot">
              <div className="row">
                <button className="go" onClick={() => go("")}>
                  เริ่มเดิน
                </button>
                {saved && (
                  <button className="quiet" onClick={() => {
                    const latest = refreshSaved();
                    if (latest) go(latest);
                  }}>
                    กลับไปโลกของคุณ
                  </button>
                )}
              </div>
              {saved?.temporary && (
                <p className="note" role="status">เครื่องนี้จำโลกใบล่าสุดไม่ได้ กลับไปเก็บภาพไว้ก่อนโหลดหน้าใหม่นะ</p>
              )}
              <Leave />
              {soundButton}
              <p className="tiny">
                ที่พักใจ ไม่ใช่การประเมินทางจิตวิทยา <Link href="/about">อ่านเพิ่ม</Link>
              </p>
            </div>
          </>
        )}

        {phase === "ask" && question && (
          <>
            <p className="chapter">{question.chapter}</p>
            <h1 className="ask" tabIndex={-1}>
              <Phrases>{question.title}</Phrases>
            </h1>
            <p className="sub">
              <Phrases>{question.prompt}</Phrases>
            </p>
            <div className="foot choices">
              {question.choices.map((choice, index) => (
                <button key={choice.id} onClick={() => answer(index)}>
                  {th(choice.text)}
                </button>
              ))}
              <div className="row split">
                <button className="quiet" onClick={goBack}>
                  ย้อนกลับ
                </button>
                {soundButton}
              </div>
            </div>
          </>
        )}

        {(phase === "reply" || phase === "arrive") && (
          <Line text={phase === "reply" ? (answers[answers.length - 1]?.reply ?? "") : arrivalLine} onDone={advance} />
        )}

        {phase === "result" && result && (
          <>
            {visit ? (
              <p className="from phrase" style={fresh ? turn(0) : undefined}>
                {/* Without answers in the address nobody sent this: it was found in a search, a list or a QR code. */}
                {passing ? "หนึ่งในสิบสองโลกของโลกข้างใน" : "มีคนอยากให้คุณแวะมาพักที่นี่"}
              </p>
            ) : (
              <p className="chapter phrase" style={fresh ? turn(0) : undefined}>
                ถึงปลายทาง
              </p>
            )}
            <h1 className="world" tabIndex={-1}>
              <span className="phrase" style={fresh ? turn(1) : undefined}>
                {result.worldName}
              </span>
            </h1>
            <p className="sub">
              <Phrases from={fresh ? 3 : undefined}>{result.quote}</Phrases>
            </p>
            <div className="foot">
              <p className="comfort">
                <Phrases from={fresh ? comfortAt : undefined}>{result.comfort}</Phrases>
              </p>
              <div className={fresh ? "row late" : "row"}>
                <button className="go" onClick={rest}>
                  นั่งพักที่นี่
                </button>
                {visit ? (
                  <HomeLink className="quiet" href="/">
                    ไปหาโลกของคุณ
                  </HomeLink>
                ) : (
                  <Keep result={result} code={code!} />
                )}
              </div>
              {!visit && saved?.temporary && saved.code === code && (
                <p className="note" role="status">บันทึกโลกใบนี้ในเครื่องไม่ได้ เก็บภาพไว้ก่อนปิดหน้านี้นะ</p>
              )}
            </div>
          </>
        )}

        {phase === "rest" && <Rest land={land} onLeave={leaveRest} />}
      </main>

      {phase === "result" && result && (
        <section className="more" style={{ background: groundColourFor(ids, world) }}>
          <div>
            {/* Nobody who only passes by is told what they are like: for them the reading is what this world would say, if they walked here. */}
              <details className="read" open={reading} onToggle={(event) => setReading(event.currentTarget.open)}>
                <summary>{passing ? "ถ้าคุณเดินมาถึงโลกนี้" : visit ? "อ่านโลกใบนี้" : "โลกนี้เห็นอะไรในตัวคุณ"}</summary>
            {answers.length === 5 && (
              <>
                <h2>{visit ? "โลกนี้ก่อตัวจาก" : "โลกนี้ก่อตัวจากสิ่งที่คุณเลือก"}</h2>
                <ul>
                  {answers.map((answer) => (
                    <li key={answer.id}>{th(answer.text)}</li>
                  ))}
                </ul>
              </>
            )}
            <h2>ที่นี่เห็นอะไรในตัวคุณ</h2>
            <p>{th(result.seen)}</p>
            <h2>สิ่งดี ๆ ที่อยู่กับคุณมาตลอด</h2>
            <ul>
              {result.strengths.map((strength) => (
                <li key={strength}>{strength}</li>
              ))}
            </ul>
            <h2>เรื่องที่คุณอาจไม่เคยบอกใคร</h2>
            <p>{th(result.untold)}</p>
            <h2>ก้าวเล็ก ๆ สำหรับวันนี้</h2>
            <p>{th(result.smallStep)} ถ้ายังไม่ไหว ไว้วันอื่นก็ได้</p>
              </details>
            {!visit && <Install />}
            <div className="row">
              {visit ? (
                <HomeLink className="quiet" href="/">
                  ไปหาโลกของคุณ
                </HomeLink>
              ) : (
                <button className="quiet" onClick={() => go(null)}>
                  ออกเดินอีกครั้ง
                </button>
              )}
              {soundButton}
            </div>
            <p className="tiny">
              ถ้าช่วงนี้หนักเกินกว่าจะอยู่กับมันคนเดียว มีคนพร้อมฟังคุณที่สายด่วนสุขภาพจิต <a href="tel:1323">1323</a> โทรฟรี ตลอด 24 ชั่วโมง
            </p>
          </div>
        </section>
      )}
    </>
  );
}

function useLand(
  canvas: RefObject<HTMLCanvasElement | null>,
  main: RefObject<HTMLElement | null>,
  ids: string[],
  world: NatureResult["id"] | undefined,
  phase: Phase
) {
  const land = useRef<Land | null>(null);
  const place = useRef<() => void>(() => {});
  land.current ??= new Land();
  const key = ids.join();

  useEffect(() => {
    land.current!.set(key ? key.split(",") : [], world);
  }, [key, world]);

  useEffect(() => {
    const view = canvas.current!;
    const scene = land.current!;
    // If drawing is unavailable the walk still works on the page's plain dark background.
    const context = view.getContext("2d");
    if (!context) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const tile = document.createElement("canvas");
    tile.width = tile.height = 160;
    const grain = tile.getContext("2d");
    if (!grain) return;
    const pixels = grain.createImageData(160, 160);
    paintGrain(pixels.data);
    grain.putImageData(pixels, 0, 0);
    scene.grain = tile;

    let width = 0,
      height = 0,
      frame = 0,
      last = performance.now(),
      waited = 0,
      first = true;
    const wake = () => {
      if (!frame && !document.hidden) frame = requestAnimationFrame(loop);
    };
    const fit = () => {
      const ratio = Math.min(devicePixelRatio || 1, 2);
      width = view.clientWidth;
      height = view.clientHeight;
      view.width = width * ratio;
      view.height = height * ratio;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      place.current();
      scene.draw(context, width, height, last / 1000);
    };
    place.current = () => {
      if (!height) return;
      const unit = Math.min(width, 620, height * 0.75) / 375;
      // On short screens the words reach below the upper sky, so the shade follows them down.
      const words = [...(main.current?.querySelectorAll<HTMLElement>("h1, .sub, .say") ?? [])];
      const low = Math.max(0, ...words.map((word) => word.getBoundingClientRect().bottom + scrollY));
      scene.shadeTo = Math.min(1, Math.max(SHADE, (low + 8 * unit) / height));
      // Raise the ground on short screens, so the first choice never sits on the traveller.
      // With nothing to read down there, the land fills the screen.
      const foot = main.current?.querySelector<HTMLElement>(".foot");
      const top = foot ? foot.getBoundingClientRect().top + scrollY : 0;
      scene.frontTo = foot ? Math.max(0.36, Math.min(0.74, (top - 24 * unit) / height)) : 0.76;
      wake();
    };
    const loop = (now: number) => {
      frame = 0;
      scene.still = motion.matches;
      // With reduced motion nothing moves, so one picture lasts until something changes.
      if (!scene.still) wake();
      waited += Math.min((now - last) / 1000, 0.1);
      last = now;
      if (!scene.still && (waited < 1 / 32 || scrollY > height)) return;
      if (first) scene.snap();
      first = false;
      scene.step(waited);
      scene.draw(context, width, height, now / 1000);
      waited = 0;
    };
    // A hidden tab has nobody to paint for.
    const seen = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      last = performance.now();
      wake();
    };
    const resize = new ResizeObserver(fit);
    resize.observe(view);
    fit();
    wake();
    document.addEventListener("visibilitychange", seen);
    motion.addEventListener("change", wake);
    void document.fonts.ready.then(() => place.current());
    return () => {
      place.current = () => {};
      cancelAnimationFrame(frame);
      resize.disconnect();
      document.removeEventListener("visibilitychange", seen);
      motion.removeEventListener("change", wake);
    };
  }, [canvas, main]);

  useEffect(() => place.current(), [phase, key, world]);
  return land;
}

function useAmbience(ids: string[], world: NatureResult["id"] | undefined) {
  const player = useRef<Ambience | null>(null);
  const [on, setOn] = useState(false);
  const [failed, setFailed] = useState(false);
  const key = ids.join();
  useEffect(() => {
    player.current ??= new Ambience();
    player.current.set(soundsFor(key ? key.split(",") : [], world));
  }, [key, world]);
  useEffect(() => {
    const wake = () => document.visibilityState === "visible" && player.current?.wake();
    document.addEventListener("visibilitychange", wake);
    return () => {
      document.removeEventListener("visibilitychange", wake);
      player.current?.dispose();
      player.current = null;
    };
  }, []);
  // The button only says the sound is on once it really plays.
  const toggle = async () => {
    setFailed(false);
    if (on) {
      player.current?.stop();
      return setOn(false);
    }
    const playing = (await player.current?.start().catch(() => false)) ?? false;
    if (!playing) player.current?.dispose();
    setOn(playing);
    setFailed(!playing);
  };
  return { on, failed, toggle };
}

/** One line of the walk. It moves on by itself, and waits while someone is still with it. */
function Line({ text, onDone }: { text: string; onDone: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  const left = useRef(lingerFor(text));
  const [holds, setHolds] = useState({ over: false, down: false, keys: false });
  const held = holds.over || holds.down || holds.keys;
  const hold = (more: Partial<typeof holds>) => setHolds((now) => ({ ...now, ...more }));

  useEffect(() => button.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    if (held) return;
    const from = performance.now();
    const timer = setTimeout(onDone, Math.max(left.current, 900));
    return () => {
      clearTimeout(timer);
      left.current -= performance.now() - from;
    };
  }, [held, onDone]);

  return (
    <button
      ref={button}
      className="line"
      onClick={onDone}
      onFocus={(event) => hold({ keys: CSS.supports("selector(:focus-visible)") && event.currentTarget.matches(":focus-visible") })}
      onBlur={() => hold({ keys: false })}
      onPointerDown={() => hold({ down: true })}
      onPointerUp={() => hold({ down: false })}
      onPointerCancel={() => hold({ down: false })}
      onPointerLeave={() => hold({ down: false })}
    >
      <span
        role="status"
        className="say"
        onPointerEnter={(event) => event.pointerType === "mouse" && hold({ over: true })}
        onPointerLeave={() => hold({ over: false })}
      >
        <Phrases>{text}</Phrases>
      </span>
    </button>
  );
}

function Rest({ land, onLeave }: { land: RefObject<Land | null>; onLeave: () => void }) {
  const [text, setText] = useState("ค่อย ๆ หายใจไปด้วยกันนะ");
  useEffect(() => {
    const scene = land.current!;
    const started = performance.now() + 2600;
    const timer = setInterval(() => {
      const seconds = (performance.now() - started) / 1000;
      if (seconds < 0) return;
      const round = Math.floor(seconds / 10);
      const at = seconds % 10;
      if (round >= ROUNDS) {
        clearInterval(timer);
        scene.breath = 0;
        setText("อยู่ต่ออีกหน่อยก็ได้ ไม่มีใครเร่ง");
        return;
      }
      scene.breath = at < 4 ? Math.sin((at / 4) * (Math.PI / 2)) : Math.cos(((at - 4) / 6) * (Math.PI / 2));
      setText(REST_LINES[round][at < 4 ? 0 : 1]);
    }, 50);
    const leave = (event: KeyboardEvent) => {
      if (event.key === "Escape") onLeave();
    };
    addEventListener("keydown", leave);
    return () => {
      clearInterval(timer);
      removeEventListener("keydown", leave);
      scene.breath = 0;
    };
  }, [land, onLeave]);
  return (
    <button className="line rest" onClick={onLeave} autoFocus>
      <span role="status">
        <span key={text} className="say">
          {th(text)}
        </span>
      </span>
      <small>แตะเมื่ออยากกลับ</small>
    </button>
  );
}

function Keep({ result, code }: { result: NatureResult; code: string }) {
  // v changes when the picture itself changes, so nobody is served yesterday's from their browser's memory.
  const picture = `/result-image/${result.id}?a=${code}&v=3`;
  const sheet = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [showing, setShowing] = useState(false);
  const [note, setNote] = useState<ReactNode>("");
  const inside = useInApp();

  // The picture is a step of its own, so the phone's back button closes it.
  useEffect(() => {
    const release = guardDialog(sheet.current!);
    const follow = () => {
      const box = sheet.current;
      if (!box || here().sheet === box.hasAttribute("open")) return;
      if (box.hasAttribute("open")) closeDialog(box);
      else openDialog(box);
      setShowing(box.hasAttribute("open"));
    };
    follow();
    addEventListener("popstate", follow);
    return () => {
      removeEventListener("popstate", follow);
      release();
    };
  }, []);
  const show = () => {
    push({ mine: here().mine, sheet: true });
    // Safari and some touch browsers do not focus the button that opened the sheet.
    trigger.current?.focus({ preventScroll: true });
    if (sheet.current) openDialog(sheet.current);
    setShowing(true);
  };
  const shut = () => {
    // A native close event is queued. Back may already have been followed by another open.
    if (!sheet.current || sheet.current.hasAttribute("open")) return;
    setShowing(false);
    queueMicrotask(() => {
      if (!sheet.current?.hasAttribute("open")) trigger.current?.focus({ preventScroll: true });
    });
    if (here().sheet) stepBack();
  };
  const close = () => {
    if (sheet.current) closeDialog(sheet.current);
  };

  // Ready before the tap: phones only open the share sheet straight after one.
  useEffect(() => {
    const stop = new AbortController();
    fetch(picture, { signal: stop.signal })
      .then((response) => (response.ok ? response.blob() : Promise.reject(new Error(String(response.status)))))
      .then((blob) => setFile(new File([blob], `lok-khang-nai-${result.id}.jpg`, { type: "image/jpeg" })))
      .catch(() => {});
    return () => stop.abort();
  }, [picture, result.id]);

  const keepPicture = async () => {
    if (!file && !navigator.onLine) return setNote("ตอนนี้ไม่มีอินเทอร์เน็ต ต่อได้เมื่อไหร่ค่อยกลับมาเก็บภาพนะ");
    const touch = matchMedia("(pointer: coarse)").matches;
    if (file && touch && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return;
      } catch (error) {
        if ((error as Error).name === "AbortError") return;
      }
    }
    // In-app browsers such as LINE and Instagram ignore downloads, so show the picture to press and hold.
    if (!file || touch) return show();
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  };

  const send = async () => {
    const url = `${location.origin}/result/${result.id}?a=${code}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: result.worldName, text: result.quote, url });
        return;
      } catch (error) {
        if ((error as Error).name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setNote("คัดลอกลิงก์แล้ว");
    } catch {
      setNote(<span className="address">{url}</span>);
    }
  };

  return (
    <>
      <button className="quiet" ref={trigger} onClick={keepPicture}>
        เก็บภาพไว้
      </button>
      <button className="quiet" onClick={send}>
        ส่งให้เพื่อน
      </button>
      {note && (
        <p className="note" role="status">
          {note}
        </p>
      )}
      <dialog ref={sheet} className="sheet" aria-label="ภาพโลกของคุณ" onClose={shut}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {showing && <img src={picture} width={1080} height={1920} alt={`${result.worldName} ${result.quote}`} onError={() => (close(), setNote("ตอนนี้วาดภาพให้ไม่ทัน อีกสักครู่ลองใหม่นะ"))} />}
        <p>{inside ? "กดค้างที่ภาพเพื่อบันทึก ถ้าเก็บไม่ได้ แคปหน้าจอนี้ไว้แทนได้นะ" : "กดค้างที่ภาพเพื่อบันทึก"}</p>
        <button className="go" onClick={close}>
          กลับไปโลกของคุณ
        </button>
      </dialog>
    </>
  );
}
