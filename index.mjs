// index.mjs — magpie-gongyi-plugins
//
// One package, three provider plugins. Magpie's plugin host turns every function
// export of a package into its own provider plugin, so a single install gives you
// apifuli, 星驰API and 100milionseek at once:
//
//   magpie plugin add github:siweimidu/magpie-gongyi-plugins
//
// Each plugin is an OpenAI-compatible provider (use the site's model key) plus a
// daily check-in (use your site account) — see README for details.

import { buildRelay } from "./lib/relay.mjs";
import { apifuli, xingchi, milionseek } from "./lib/sites.mjs";

export const ApifuliPlugin = (input, options = {}) => buildRelay(apifuli, input, options);
export const XingchiPlugin = (input, options = {}) => buildRelay(xingchi, input, options);
export const MilionseekPlugin = (input, options = {}) => buildRelay(milionseek, input, options);
