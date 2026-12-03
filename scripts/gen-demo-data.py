"""Regenerates packages/demo-data/src/items.ts from supabase/seed.sql so the offline demo matches the database seed."""
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
seed = (ROOT / 'supabase/seed.sql').read_text()
block = seed.split('insert into seed_items values', 1)[1].split(';\n', 1)[0]
pattern = r"\('([^']*)', '([^']*)', '([^']*)', '([^']*)', (\d+), '\{([^}]*)\}', '\{([^}]*)\}', '\{([^}]*)\}', '\{([^}]*)\}'\)"
arr = lambda x: [i for i in x.split(',') if i]
items = [
    dict(menu=r[0], section=r[1], name=r[2], description=r[3], pricePence=int(r[4]), tags=arr(r[5]),
         dietary=arr(r[6]), contains=arr(r[7]), mayContain=arr(r[8]))
    for r in re.findall(pattern, block)
]
header = """// GENERATED from supabase/seed.sql by scripts/gen-demo-data.py. Do not edit by hand.
// Fictional venue. Allergen data is SAMPLE DATA for demonstration only.
export interface DemoItem {
  menu: string; section: string; name: string; description: string; pricePence: number;
  tags: string[]; dietary: string[]; contains: string[]; mayContain: string[];
}
export const DEMO_ITEMS: DemoItem[] = """
(ROOT / 'packages/demo-data/src/items.ts').write_text(header + json.dumps(items, indent=2, ensure_ascii=False) + ';\n')
print(f'Wrote {len(items)} items')
