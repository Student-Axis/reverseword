import { NextRequest, NextResponse } from "next/server";
import { OPENDICT_BASE, fetchOpendict, getApiKey, toArray, type OpenDictErrorBody } from "@/lib/opendict";
import type { DictionarySearchResult, DictionarySense } from "@/lib/types";

interface RawSense {
  sense_no: string;
  definition: string;
  pos?: string;
  type: string;
  target_code: string;
}

interface RawItem {
  word: string;
  sense: RawSense | RawSense[];
}

interface RawSearchBody extends OpenDictErrorBody {
  channel?: {
    total: string;
    item?: RawItem | RawItem[];
  };
}

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim();
  if (!q) {
    return NextResponse.json({ error: "검색어(q)가 필요합니다." }, { status: 400 });
  }

  let key: string;
  try {
    key = getApiKey();
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }

  const url = new URL(`${OPENDICT_BASE}/search`);
  url.searchParams.set("key", key);
  url.searchParams.set("q", q);
  url.searchParams.set("req_type", "json");
  url.searchParams.set("part", "word");
  url.searchParams.set("num", "20");

  const body = await fetchOpendict<RawSearchBody>(url);

  if (body.error) {
    return NextResponse.json(
      { error: `우리말샘 API 오류(${body.error.error_code}): ${body.error.message}` },
      { status: 502 },
    );
  }

  const items = toArray(body.channel?.item);
  const results: DictionarySearchResult[] = items.map((item) => ({
    word: item.word,
    senses: toArray(item.sense).map(
      (s): DictionarySense => ({
        senseNo: s.sense_no,
        definition: s.definition,
        pos: s.pos,
        type: s.type,
        targetCode: s.target_code,
      }),
    ),
  }));

  return NextResponse.json({ results });
}
