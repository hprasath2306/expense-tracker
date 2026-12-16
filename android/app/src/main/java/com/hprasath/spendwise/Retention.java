package com.hprasath.spendwise;

import java.util.*;

/** Local calendar boundaries. Keep the latest verified copy in each non-empty period. */
final class Retention {
    static final List<String> MODES = Arrays.asList("daily","three","weekly","monthly","manual");

    static boolean due(String mode, long last, long now) {
        if ("manual".equals(mode)) return false;
        if (last == 0) return true;
        Calendar next = day(last);
        if ("monthly".equals(mode)) next.add(Calendar.MONTH, 1);
        else next.add(Calendar.DATE, "weekly".equals(mode) ? 7 : "three".equals(mode) ? 3 : 1);
        return now >= next.getTimeInMillis();
    }

    private static Calendar day(long time) {
        Calendar c = Calendar.getInstance(Locale.US);
        c.setTimeInMillis(time);
        c.set(Calendar.HOUR_OF_DAY, 0);
        c.set(Calendar.MINUTE, 0);
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        return c;
    }

    static boolean risky(int previous, int current) {
        return previous > 0 && current * 2L <= previous;
    }

    static Set<String> expired(Map<String, Long> verified, String mode, long now) {
        Set<String> remove = new LinkedHashSet<>();
        if (!MODES.contains(mode) || "manual".equals(mode)) return remove;
        List<String> ids = new ArrayList<>(verified.keySet());
        Collections.sort(ids, (a,b) -> Long.compare(verified.get(b), verified.get(a)));
        Set<Long> days = new HashSet<>(), weeks = new HashSet<>();
        Set<Integer> months = new HashSet<>(), years = new HashSet<>();
        Calendar today = day(now);
        int year = today.get(Calendar.YEAR);
        int month = year * 12 + today.get(Calendar.MONTH);
        long week = monday(today);
        int recent = "monthly".equals(mode) ? 12 : "weekly".equals(mode) ? 4 : 7;
        for (String id : ids) {
            long time = verified.get(id);
            if (time > now || time <= 0) return Collections.emptySet();
            Calendar d = day(time);
            int y = d.get(Calendar.YEAR), m = y * 12 + d.get(Calendar.MONTH);
            long w = monday(d);
            boolean keep = days.size() < recent && days.add(d.getTimeInMillis());
            if (w < week && !"monthly".equals(mode) && weeks.size() < 4 && weeks.add(w)) keep = true;
            if (m < month && months.size() < 12 && months.add(m)) keep = true;
            if (y < year && years.add(y)) keep = true;
            if (!keep) remove.add(id);
        }
        return remove;
    }

    private static long monday(Calendar date) {
        Calendar c = (Calendar)date.clone();
        c.add(Calendar.DATE, -((c.get(Calendar.DAY_OF_WEEK) + 5) % 7));
        return c.getTimeInMillis();
    }
}
