/** Assign overlapping intervals to separate lanes without changing their times.
 * @param {{key:string,start:number,end:number}[]} intervals
 */
export function layoutIntervals(intervals) {
  const sorted = [...intervals].sort(
    (a, b) => a.start - b.start || a.end - b.end,
  );
  const result = [];
  let group = [],
    ends = [],
    groupEnd = -1;
  function flush() {
    for (const item of group) result.push({ ...item, lanes: ends.length });
    group = [];
    ends = [];
    groupEnd = -1;
  }
  for (const item of sorted) {
    if (item.end <= item.start) continue;
    if (item.start >= groupEnd) flush();
    let lane = ends.findIndex((end) => end <= item.start);
    if (lane === -1) lane = ends.length;
    ends[lane] = item.end;
    group.push({ key: item.key, lane });
    groupEnd = Math.max(groupEnd, item.end);
  }
  flush();
  return result;
}
export function minuteOfDay(iso) {
  const time = iso.slice(11, 16);
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}
