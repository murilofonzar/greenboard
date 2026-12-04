import GreenboardBrand from "../components/GreenboardBrand";
import { useEffect, useState } from "react";

export default function Home({ onStart }: { onStart: () => void }) {
  const [text, setText] = useState("");
  const full = "Greenboard";

  useEffect(() => {
    let i = 0;
    const interval = setInterval(() => {
      setText(full.slice(0, i));
      i++;
      if (i > full.length) clearInterval(interval);
    }, 120);

    const timeout = setTimeout(onStart, 2000);
    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [onStart]);

  return (
    <div className="flex items-center justify-center h-screen">
      <h1 className="text-5xl chalk"><GreenboardBrand name={text} /></h1>
    </div>
  );
}
