"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import Install, { useOffline } from "@/components/Install";
import { arrivalLine, questions } from "@/data/quiz";
import { Ambience } from "@/lib/ambience";
import { Land, paintGrain } from "@/lib/land";
import { decodeAnswers, getNatureResult } from "@/lib/personality";
import { soundsFor } from "@/lib/sounds";
import { th } from "@/lib/thai";
import type { NatureResult } from "@/types/quiz";

type Phase = "intro" | "ask" | "reply" | "arrive" | "result" | "rest";
type Props = { shared?: { result: NatureResult; code: string | null } };

const SAVED = "innerlands.world";
const REPLY_MS = 2700;
const ARRIVE_MS = 2600;
const ROUNDS = 6;
const REST_LINES = [
  "หายใจเข้า|หายใจออก",
  "หายใจเข้า|ปล่อยไหล่ลง",
  "หายใจเข้า|คลายคิ้ว คลายมือ",
  "หายใจเข้า|ตอนนี้ยังไม่ต้องทำอะไร",
  "หายใจเข้า|คุณทำดีที่สุดของวันนี้แล้ว",
  "หายใจเข้า|ขอบคุณที่แวะมาพักนะ"
].map((pair) => pair.split("|"));

const phaseFor = (code: string | null): Phase => (code === null ? "intro" : code.length === 5 ? "result" : "ask");
const codeInUrl = () => {
  const code = new URLSearchParams(location.search).get("a");
  return code === "" || decodeAnswers(code) ? code : null;
};
const load = () => {
  try {
    return localStorage.getItem(SAVED);
  } catch {
    return null;
  }
};
const save = (code: string) => {
  try {
    localStorage.setItem(SAVED, code);
  } catch {
    /* private mode: nothing to keep */
  }
};

/** Breaks lines only between phrases, never inside one. */
const Phrases = ({ children }: { children: string }) =>
  th(children)
    .split(" ")
    .map((phrase, index) => (
      <span key={index} className="phrase">
        {phrase}{" "}
      </span>
    ));

export default function Journey({ shared }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const main = useRef<HTMLElement>(null);
  const pushed = useRef(0);
  const [phase, setPhase] = useState<Phase>(shared ? "result" : "intro");
  const [code, setCode] = useState<string | null>(shared?.code ?? null);
  const [saved, setSaved] = useState<string | null>(null);

  const step = `${phase}${code}`;
  const firstStep = useRef(step);

  const answers = decodeAnswers(code) ?? [];
  const finished = phase === "arrive" || phase === "result" || phase === "rest";
  const result = shared?.result ?? (answers.length === 5 ? getNatureResult(answers) : null);
  const ids = shared && !answers.length ? ["shelter-cabin"] : answers.map((answer) => answer.id);
  const world = finished ? result?.id : undefined;
  const land = useLand(canvas, main, ids, world, phase);
  const sound = useAmbience(ids, world);
  useOffline();

  // Every step lives in the address, so refresh and the phone's own back button both work.
  useEffect(() => {
    if (shared) return;
    const read = () => {
      const now = codeInUrl();
      setCode(now);
      setPhase(phaseFor(now));
      setSaved(decodeAnswers(load())?.length === 5 ? load() : null);
    };
    const back = () => {
      pushed.current = Math.max(0, pushed.current - 1);
      read();
    };
    read();
    addEventListener("popstate", back);
    return () => removeEventListener("popstate", back);
  }, [shared]);

  const go = useCallback((next: string | null, then: Phase = phaseFor(next)) => {
    history.pushState(null, "", next === null ? "/" : `/?a=${next}`);
    pushed.current++;
    setCode(next);
    setPhase(then);
  }, []);

  const goBack = () => {
    if (pushed.current) return history.back();
    const previous = code ? code.slice(0, -1) : null;
    history.replaceState(null, "", previous === null ? "/" : `/?a=${previous}`);
    setCode(previous);
    setPhase(phaseFor(previous));
  };

  const advance = useCallback(() => {
    if (phase === "reply") setPhase(code?.length === 5 ? "arrive" : "ask");
    if (phase === "arrive") setPhase("result");
  }, [phase, code]);

  useEffect(() => {
    if (phase !== "reply" && phase !== "arrive") return;
    const timer = setTimeout(advance, phase === "reply" ? REPLY_MS : ARRIVE_MS);
    return () => clearTimeout(timer);
  }, [phase, advance]);

  useEffect(() => {
    if (phase === "result" && !shared && code) save(code);
    window.scrollTo(0, 0);
    main.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  }, [phase, code, shared]);

  const soundButton = (
    <button className="quiet" aria-pressed={sound.on} onClick={sound.toggle}>
      {sound.on ? "ปิดเสียง" : "เปิดเสียงธรรมชาติ"}
    </button>
  );
  const question = questions[answers.length];

  return (
    <>
      <canvas ref={canvas} className="land" aria-hidden="true" />
      <main ref={main} key={step} className={step === firstStep.current ? undefined : "fade"}>
        {phase === "intro" && (
          <>
            <h1 className="name" tabIndex={-1}>
              โลกข้างใน
            </h1>
            <p className="sub">
              <Phrases>วันนี้เป็นยังไงบ้าง ไม่ต้องตอบตอนนี้ก็ได้ เดินเล่นด้วยกันสักห้าก้าว แล้วมาดูว่าข้างในของคุณเป็นโลกแบบไหน</Phrases>
            </p>
            <div className="foot">
              <div className="row">
                <button className="go" onClick={() => go("")}>
                  เริ่มเดินไปด้วยกัน
                </button>
                {saved && (
                  <button className="quiet" onClick={() => go(saved)}>
                    กลับไปโลกของคุณ
                  </button>
                )}
              </div>
              <p className="note">ไม่มีคำตอบที่ผิด ตอบตามใจได้เลย ที่นี่เป็นที่พักใจ ไม่ใช่การประเมินทางจิตวิทยา</p>
              {soundButton}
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
                <button key={choice.id} onClick={() => go(`${code}${index}`, "reply")}>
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
          <button className="line" onClick={advance}>
            <span role="status">
              <Phrases>{phase === "reply" ? (answers[answers.length - 1]?.reply ?? "") : arrivalLine}</Phrases>
            </span>
          </button>
        )}

        {phase === "result" && result && (
          <>
            {shared ? <p className="from">มีคนอยากให้คุณแวะมาพักที่นี่</p> : <p className="chapter">ถึงปลายทาง</p>}
            <h1 className="world" tabIndex={-1}>
              {result.worldName}
            </h1>
            <p className="sub">
              <Phrases>{result.quote}</Phrases>
            </p>
            <div className="foot">
              <p className="comfort">
                <Phrases>{result.comfort}</Phrases>
              </p>
              <div className="row">
                <button className="go" onClick={() => setPhase("rest")}>
                  นั่งพักที่นี่
                </button>
                {shared ? (
                  <a className="quiet" href="/">
                    ไปหาโลกของคุณ
                  </a>
                ) : (
                  <Keep result={result} code={code!} />
                )}
              </div>
            </div>
          </>
        )}

        {phase === "rest" && <Rest land={land} onLeave={() => setPhase("result")} />}
      </main>

      {phase === "result" && result && (
        <section className="more" style={{ background: land.current?.groundColour }}>
          <div>
            {answers.length === 5 && (
              <>
                <h2>{shared ? "โลกนี้ก่อตัวจาก" : "โลกนี้ก่อตัวจากสิ่งที่คุณเลือก"}</h2>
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
            {!shared && <Install />}
            <p className="care">
              ถ้าช่วงนี้หนักเกินกว่าจะอยู่กับมันคนเดียว มีคนพร้อมฟังคุณที่สายด่วนสุขภาพจิต <a href="tel:1323">1323</a> โทรฟรี ตลอด 24 ชั่วโมง
            </p>
            <div className="row">
              {shared ? (
                <a className="quiet" href="/">
                  ไปหาโลกของคุณ
                </a>
              ) : (
                <button className="quiet" onClick={() => go(null)}>
                  ออกเดินอีกครั้ง
                </button>
              )}
              {soundButton}
            </div>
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
    const context = view.getContext("2d")!;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const tile = document.createElement("canvas");
    tile.width = tile.height = 160;
    const grain = tile.getContext("2d")!;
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
    // Raise the ground on short screens, so the first choice never sits on the traveller.
    place.current = () => {
      const foot = main.current?.querySelector<HTMLElement>(".foot");
      if (!height) return;
      if (!foot) {
        // Nothing to read down there, so let the land fill the screen.
        scene.frontTo = 0.76;
        return;
      }
      const unit = Math.min(width, 620, height * 0.75) / 375;
      const top = foot.getBoundingClientRect().top + scrollY;
      scene.frontTo = Math.max(0.36, Math.min(0.74, (top - 24 * unit) / height));
    };
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const elapsed = Math.min((now - last) / 1000, 0.1);
      last = now;
      waited += elapsed;
      if (waited < 1 / 32 || scrollY > height) return;
      scene.still = motion.matches;
      if (first) scene.snap();
      first = false;
      scene.step(waited);
      scene.draw(context, width, height, now / 1000);
      waited = 0;
    };
    const resize = new ResizeObserver(fit);
    resize.observe(view);
    fit();
    frame = requestAnimationFrame(loop);
    void document.fonts.ready.then(() => place.current());
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
    };
  }, [canvas, main]);

  useEffect(() => place.current(), [phase, key]);
  return land;
}

function useAmbience(ids: string[], world: NatureResult["id"] | undefined) {
  const player = useRef<Ambience | null>(null);
  const [on, setOn] = useState(false);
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
  const toggle = () => {
    if (on) player.current?.stop();
    else void player.current?.start();
    setOn(!on);
  };
  return { on, toggle };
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
      <span key={text} role="status">
        {th(text)}
      </span>
      <small>แตะเมื่ออยากกลับ</small>
    </button>
  );
}

function Keep({ result, code }: { result: NatureResult; code: string }) {
  const picture = `/result-image/${result.id}?a=${code}`;
  const [file, setFile] = useState<File | null>(null);
  const [showing, setShowing] = useState(false);
  const [note, setNote] = useState("");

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
    if (!file || touch) return setShowing(true);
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
      setNote(url);
    }
  };

  return (
    <>
      <button className="quiet" onClick={keepPicture}>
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
      {showing && (
        <div className="sheet" role="dialog" aria-modal="true" aria-label="ภาพโลกของคุณ">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={picture} alt={`${result.worldName} ${result.quote}`} />
          <p>กดค้างที่ภาพเพื่อบันทึก</p>
          <button className="go" autoFocus onClick={() => setShowing(false)}>
            กลับไปโลกของคุณ
          </button>
        </div>
      )}
    </>
  );
}
