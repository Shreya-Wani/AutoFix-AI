import Reporter from "./reporter/Reporter";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/manrope";
import "./shop/shop.css";
import Store from "./shop/Store";
createRoot(document.getElementById("root")).render(
  <Store Reporter={Reporter} />,
);
