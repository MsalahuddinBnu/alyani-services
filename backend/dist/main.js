import { createApp } from './create-app.js';
const app = await createApp();
await app.listen(process.env.PORT || 3000, '0.0.0.0');
//# sourceMappingURL=main.js.map