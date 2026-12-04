import logo from "../assets/greenboard-logo.svg";

export default function GreenboardBrand({ name = "Greenboard" }: { name?: string }) {
  return (
    <span className="inline-flex items-center gap-2 align-middle">
      <img src={logo} alt="" className="h-[1.15em] w-[1.3em] shrink-0" />
      <span>{name}</span>
    </span>
  );
}
