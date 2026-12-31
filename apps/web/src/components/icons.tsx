const PATHS = {
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5 12 4.5 4.5", cart: "M3 4h2l2.4 11h10.2L20 8H6.2M9 20h.01M17 20h.01", user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7.5 8c1-3.6 4-5 7.5-5s6.5 1.4 7.5 5",
  home: "m4 11 8-7 8 7v9h-5v-6H9v6H4z", books: "M5 4h4v16H5zM9 4h4v16H9zM14.2 5.2l3.8-1 3.6 14.6-3.8 1z", truck: "M3 6h11v10H3zM14 9h4l3 3.5V16h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm10 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  heart: "M12 20s-7.5-4.6-9-9.3C2 7.2 4.2 4.5 7.2 4.5c2 0 3.7 1.1 4.8 2.9 1.1-1.8 2.8-2.9 4.8-2.9 3 0 5.2 2.7 4.2 6.2C19.5 15.4 12 20 12 20Z",
  left: "m14.5 5-7 7 7 7", right: "m9.5 5 7 7-7 7", close: "m6 6 12 12M18 6 6 18", check: "m5 12.5 4.5 4.5L19 7.5", plus: "M12 5v14M5 12h14", minus: "M5 12h14", filter: "M4 6h16M7 12h10M10 18h4", store: "M4 10v10h16V10M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0Zm7 10v-5h4v5", copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  person: "M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2", press: "M5 3h14v6H5zM3 9h18v8H3zM7 14h10v7H7z", pen: "m4 20 1-5L16 4l4 4L9 19z", flip: "M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5",
};
export type IconName = keyof typeof PATHS;
export function Icon({ name, className = "size-6" }: { name: IconName; className?: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${/(^|\s)size-/.test(className) ? "" : "size-6"} ${className}`} aria-hidden><path d={PATHS[name]} /></svg>;
}
