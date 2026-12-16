package com.hprasath.spendwise;
import java.util.*;
import org.junit.Test;
import static org.junit.Assert.*;

public class RetentionTest {
    private long day(int year,int month,int date) {
        return new GregorianCalendar(year,month-1,date,12,0).getTimeInMillis();
    }

    @Test public void calendarBoundaries() {
        Map<String,Long> files = new HashMap<>();
        for (int d=1; d<=365; d++) files.put("d"+d,day(2025,1,d));
        files.put("prior",day(2023,12,31));
        files.put("older",day(2023,12,30));
        files.put("duplicate",day(2025,12,31)-1);
        long today = day(2026,1,1);
        Set<String> expired = Retention.expired(files,"daily",today);
        assertTrue(expired.contains("duplicate"));
        assertTrue(expired.contains("older"));
        assertFalse(expired.contains("prior"));
        for (int d=359; d<=365; d++) assertFalse(expired.contains("d"+d));
        for (int m=1; m<=12; m++) assertFalse(expired.contains("d"+new GregorianCalendar(2025,m,0).get(Calendar.DAY_OF_YEAR)));
        for (int d=362; d>=341; d-=7) assertFalse(expired.contains("d"+d));
        assertTrue(expired.size()>340);
        assertTrue(Retention.expired(files,"manual",today).isEmpty());
        assertTrue(Retention.expired(files,"daily",day(2025,3,1)).isEmpty());
    }

    @Test public void schedulingAndLoss() {
        long jan=day(2026,1,31);
        assertTrue(Retention.due("monthly",jan,day(2026,2,28)));
        assertFalse(Retention.due("monthly",jan,day(2026,2,27)));
        assertTrue(Retention.due("three",jan,day(2026,2,3)));
        assertFalse(Retention.due("weekly",jan,day(2026,2,6)));
        assertFalse(Retention.due("manual",0,jan));
        assertTrue(Retention.risky(5,0));
        assertTrue(Retention.risky(2500,5));
        assertFalse(Retention.risky(2500,2499));
    }
}
