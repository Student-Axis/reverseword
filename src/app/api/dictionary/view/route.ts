import { NextRequest, NextResponse } from "next/server";
import { OPENDICT_BASE, fetchOpendict, getApiKey, toArray, type OpenDictErrorBody } from "@/lib/opendict";
import type { DictionaryRelation, DictionaryViewSense } from "@/lib/types";

interface RawRelation {
  word: string;
  type: string;
  /** 예: https://opendict.korean.go.kr/dictionary/view?sense_no=208129 */
  link: string;
}

interface RawSenseInfo {
  sense_no: string;
  definition: string;
  relation_info?: RawRelation | RawRelation[];
}

interface RawViewItem {
  target_code: string;
  wordInfo?: { word: string } | { word: string }[];
  senseInfo?: RawSenseInfo | RawSenseInfo[];
}

function targetCodeFromLink(link: string): string {
  return link.match(/sense_no=(\d+)/)?.[1] ?? "";
}

interface RawViewBody extends OpenDictErrorBody {
  channel?: {
    item?: RawViewItem | RawViewItem[];
  };
}

export async function GET(req: NextRequest) {
  const targetCode = req.nextUrl.searchParams.get("targetCode")?.trim();
  if (!targetCode) {
    return NextResponse.json({ error: "targetCode가 필요합니다." }, { status: 400 });
  }

  let key: string;
  try {
    key = getApiKey();
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }

  const url = new URL(`${OPENDICT_BASE}/view`);
  url.searchParams.set("key", key);
  url.searchParams.set("q", targetCode);
  url.searchParams.set("method", "target_code");
  url.searchParams.set("req_type", "json");

  const body = await fetchOpendict<RawViewBody>(url);

  if (body.error) {
    return NextResponse.json(
      { error: `우리말샘 API 오류(${body.error.error_code}): ${body.error.message}` },
      { status: 502 },
    );
  }

  const items = toArray(body.channel?.item);
  const wordInfos = items.flatMap((item) => toArray(item.wordInfo));
  const word = wordInfos[0]?.word ?? "";

  const senses: DictionaryViewSense[] = items
    .flatMap((item) => toArray(item.senseInfo))
    .map((s) => ({
      senseNo: s.sense_no,
      definition: s.definition,
      relations: toArray(s.relation_info).map(
        (r): DictionaryRelation => ({
          word: r.word,
          type: r.type,
          linkTargetCode: targetCodeFromLink(r.link),
        }),
      ),
    }));

  return NextResponse.json({ targetCode, word, senses });
}
