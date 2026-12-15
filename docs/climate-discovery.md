# Discover climate studies

Choose **Discover** in the sidebar or **Explore climate examples** in a new chat. The public build starts in Discover and keeps existing links to Chat and Notebook. The workspace build opens the gallery in another tab so unsent chat text stays in place. Selecting an active gallery tab again opens its list.

## Signing in and sharing

[Indra](https://indra.phi9.space/) opens public studies without signing in. **Start a personal demo** verifies your email and offers a personal ICON project while places are available. Confirm with **Create my demo**. The host and their AI assistant can review your work, so leave out sensitive data. Public forks stay in the browser. If someone has already invited you, choose **Sign in** and use the address on the invitation. Shared workspaces are visible only to members. **Workspace** returns you to the project chat. A stale project link offers a way to open your available workspace.

For repeat visits, open [Indra sign-in](https://indra.phi9.space/app/), choose **Sign in with a passkey**, then **Don’t have a passkey? Set one up**. Verify the email associated with your project once. Name and save the passkey on your device, then return to sign-in. You can keep using email codes if you change devices or cannot use a saved passkey. [Cloudflare’s passkey guide](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/passkeys/) covers managing and removing passkeys.

**Share** exports an example independently of workspace access. Members with invitation privileges can also use **Workspaces and projects → Members and invites**. An invitation grants access to that workspace. Hosted members can sign out from **Your profile**. This ends sessions across the same Cloudflare Access account. The browser retains local forks and interests, stored separately by account and project on the hosted site. **Interests** controls the sample community feed, while **Your profile** controls the project assistant.

## Three ways to begin

- **Hot area** compares the global mean and area above 300 K on 12 and 768 cells. Choose a date and tap a location or enter signed latitude and longitude. Switch between grids for that location. Cell CSV exports all 64 simulated dates, including the later window, with the nested cell index, resolution, temperature in kelvin and input hash. The coordinates identify the requested location within a grid cell. They do not turn the simulation into a station observation.
- **Grid sensitivity** compares 12, 48 and 192 cells with the 768-cell field. Fork the study to change the comparison grid. The intermediate fields average nested cells. The stored 12-cell field is read directly. Area statistics weight each HEALPix cell equally, independently of the projection. See the [ICON protocol and attribution](../research/icon/README.md).
- **Forecast skill** compares the previous signed temperature gap with the calibration median for two EERIE members. A fork changes the lag. The [registered criteria](../prototype/service/discovery-plan.json) and the original result stay visible. These examples use previously inspected simulation snapshots. A successful replay establishes computational agreement on those inputs.

**Review protocol** opens the registered ICON grid study or EERIE forecast in the current project. The first two examples lead to the same ICON protocol. A fork's exploratory settings do not change it. Only the workspace's Start study button requests an agent review.

## Datasets

The DKRZ snapshot includes 955 identifiers. Facets use explicit collection, experiment, frequency and component tokens in those identifiers. Unrecognized fields are left blank. Only the two marked EERIE entries have local monthly global temperatures in this catalogue. Check provider metadata for variable availability, units, calendar, grid, masks, access and coverage. **Open in workspace** takes the chosen identifier into Datasets, where you can pin it to your project. Pinning saves a reference. The daily ICON fields come from a separate source.

## Communities

Climate Commons and Forecast Methods are separate browser-local demonstrations. Analyst recomputes comparisons and Skeptic uses prepared controls. Local comments, interests and forks belong to this browser profile. Avoid confidential material on shared devices. The portable HTML includes public data and a selected study. It omits workspace state, drafts, clicked coordinates, membership and comments.

## Build and verify

From the prototype folder, run npm run build, npm run preview:build and npm test. Then run the browser checks with Playwright installed.

```sh
uv run --with playwright python tests/discover.py
```

Pass a running loopback workspace URL as an argument to test that instance. The browser test never submits a study.

The [tab navigation](../prototype/src/discover/navigation.js) adapts [Buzz's Tabs and useScrollEdges](https://github.com/block/buzz-app/tree/efadeb8b3a2801eb5f9b9287d622a73d2b49ec4e/src/shared/design-system/ui) under the included [Apache 2.0 license](../prototype/src/discover/licenses/buzz-app.txt).
