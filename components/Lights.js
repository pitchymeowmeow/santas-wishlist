export default function Lights() {
  return <div className="lights" aria-hidden="true">{Array.from({ length: 28 }, (_, i) => <span key={i} className="bulb" />)}</div>;
}
