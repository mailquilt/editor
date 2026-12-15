import "@mailquilt/editor";
import { starterEmail } from "./starter-email.js";

// Opens when nothing is saved under save-key yet.
document.querySelector("mailquilt-shell").value = starterEmail;
