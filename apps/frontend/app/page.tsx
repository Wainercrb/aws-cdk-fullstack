import Link from "next/link";
import TaskBoard from "./task-board";

export default function Home() {
  return (
    <main>
      <nav>
        <Link className="brand" href="/">p<span>•</span> pending</Link>
        <span className="local"><i /> Your personal space</span>
      </nav>
      <header>
        <p className="eyebrow">A LITTLE ORDER, A LITTLE CALM</p>
        <h1>One thing at a time<span>.</span></h1>
        <p className="subtitle">Clear your mind. Make room for what comes next.</p>
      </header>
      <TaskBoard />
      <footer>LESS NOISE. MORE ROOM TO DO.</footer>
    </main>
  );
}
