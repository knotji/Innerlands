import type { Metadata } from "next";
import Link from "next/link";
import { results } from "@/data/quiz";
import { siteName, studio } from "@/lib/site";
import { th } from "@/lib/thai";

const title = `${siteName}คืออะไร เดินยังไง และ 12 โลกมีอะไรบ้าง`;
const description = "โลกข้างในเป็นการเดินเล่นห้าก้าวผ่านธรรมชาติ ที่เล่าว่าข้างในของคุณเป็นโลกแบบไหน อ่านว่าเดินยังไง มีโลกอะไรบ้าง และคำตอบของคุณไปไหน";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/about" },
  openGraph: { title, description, siteName, url: "/about", locale: "th_TH", type: "article", images: [{ url: "/og/home", width: 1200, height: 630, alt: siteName }] },
  twitter: { card: "summary_large_image", title, description, images: ["/og/home"] }
};

export default function About() {
  return (
    <main className="about">
      <h1>{`${siteName}คืออะไร`}</h1>
      <p>{th("โลกข้างในเป็นการเดินเล่นสั้น ๆ ห้าก้าวผ่านธรรมชาติ แต่ละก้าวมีคำถามหนึ่งข้อให้เลือกตามใจ เมื่อถึงปลายทางคุณจะได้พบโลกหนึ่งใบ ที่เล่าว่าตอนนี้ข้างในของคุณเป็นแบบไหน ไม่มีคำตอบที่ผิด และแวะมาพักเมื่อไหร่ก็ได้")}</p>

      <h2>เดินยังไง</h2>
      <ol>
        <li>กดเริ่มเดิน จะเปิดเสียงธรรมชาติไปด้วยก็ได้</li>
        <li>ตอบห้าข้อตามที่ใจบอก ย้อนกลับไปเปลี่ยนคำตอบได้</li>
        <li>พบโลกของคุณ อ่านสิ่งที่โลกนี้เห็นในตัวคุณ และก้าวเล็ก ๆ สำหรับวันนี้</li>
        <li>นั่งพักที่นั่นต่อ เก็บภาพไว้ หรือส่งให้เพื่อนแวะมาพักด้วย</li>
      </ol>

      <h2>โลกทั้ง 12 ใบ</h2>
      <ul>
        {Object.values(results).map((result) => (
          <li key={result.id}>
            <Link href={`/result/${result.id}`}>{result.worldName}</Link>
          </li>
        ))}
      </ul>

      <h2>คำตอบของคุณไปไหนบ้าง</h2>
      <p>{th("คำตอบแต่ละข้อจะอยู่ในที่อยู่ของหน้านี้เป็นรหัสสั้น ๆ เราจะได้รับรหัสเมื่อวาดภาพโลกให้คุณ หรือเมื่อคุณเปิดลิงก์นั้นหรือโหลดหน้าใหม่ ถ้าคุณส่งลิงก์ให้เพื่อน เพื่อนจะเห็นทั้งโลกและคำตอบของคุณ")}</p>
      <p>{th("เราไม่ถามชื่อ ไม่ให้สมัคร และไม่เก็บคำตอบไว้ในฐานข้อมูล เครื่องแม่ข่ายอาจจดที่อยู่เน็ตกับคำขอไว้ชั่วคราวเหมือนเว็บทั่วไป โลกใบล่าสุดจะจำไว้ในเครื่องของคุณ")}</p>

      <h2>ใครเขียนข้อความ</h2>
      <p>{th("ข้อความทุกประโยคเราเขียนเอง ตั้งใจให้ที่นี่เป็นที่พักใจ ไม่ใช่การประเมิน และไม่ใช่การรักษา")}</p>

      <h2>ต้องจ่ายไหม</h2>
      <p>{th("ไม่ต้องจ่าย และไม่ต้องสมัครอะไร")}</p>

      <div className="row">
        <Link className="go" href="/">
          เริ่มเดิน
        </Link>
      </div>
      <p className="tiny">
        ถ้าช่วงนี้หนักเกินกว่าจะอยู่กับมันคนเดียว มีคนพร้อมฟังคุณที่สายด่วนสุขภาพจิต <a href="tel:1323">1323</a> โทรฟรี ตลอด 24 ชั่วโมง
      </p>
      <p className="tiny">
        ทำโดย <a href={studio.url}>{studio.name}</a>
      </p>
    </main>
  );
}
