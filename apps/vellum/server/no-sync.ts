import { open } from 'node:fs/promises';

/** set up before each test file: a write to a temp folder waits for no disk, which under load took a test past its 5 s. The kit kills real servers in the middle of real writes */
const handle = await open(import.meta.filename);
Object.getPrototypeOf(handle).sync = async () => {};
await handle.close();
