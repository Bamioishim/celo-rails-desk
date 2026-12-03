import Link from "next/link";
import { RailsMark } from "./ui";

/** Top nav shared by the landing page and the simulated demo. No announcement bar. */
export function SiteNav({ home = true }: { home?: boolean }) {
  const h = home ? "" : "/";
  return (
    <nav>
      <Link href="/" className="brand" aria-label="Rails Desk home">
        <RailsMark size={32} />
        Rails Desk
      </Link>
      <div className="links">
        <a href={`${h}#about`}>About</a>
        <a href={`${h}#features`}>Features</a>
        <a href={`${h}#how`}>How it works</a>
        <a href={`${h}#questions`}>Questions</a>
      </div>
      <div className="nav-r">
        <Link href="/app" className="btn sm out">Open the app</Link>
        <Link href="/demo" className="btn sm dark">Play the demo</Link>
      </div>
    </nav>
  );
}
