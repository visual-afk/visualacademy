import "server-only";
import { MUST_DEFAULT, MUST_NOTICE_KEY, type MustSettings } from "./mustNotice";
import { getSetting } from "./settings";

/** 저장된 필수 안내 (없거나 DB 오류면 기본값) */
export const getMustNotice = (): Promise<MustSettings> => getSetting(MUST_NOTICE_KEY, MUST_DEFAULT).catch(() => MUST_DEFAULT);
