import { db } from './db';

/** 已经存了东西，就请浏览器长期保留，别在手机空间不够时清掉。被拒绝或不支持都不影响使用 */
export async function keepStorage(): Promise<void> {
  try {
    if (!navigator.storage?.persist || (await navigator.storage.persisted())) return;
    if ((await db.persons.count()) || (await db.readings.count())) await navigator.storage.persist();
  } catch {
    // 存储不可用时不打扰
  }
}
