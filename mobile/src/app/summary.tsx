// SUMMARY TAB: averages, days on goal and a simple bar chart for the
// last 7 or 30 days.
//
// How it works:
//   1. getMealsInRange() fetches every meal in the period (one request).
//   2. We add the meals up per day (a day with no meals is "not logged").
//   3. The stats and the chart are worked out from those daily totals.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, Pressable, View, useColorScheme } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { Text, useThemeColors } from '@/components/app-text';
import { Screen } from '@/components/screen';
import { useGoals } from '@/lib/goals-context';
import { dayKey, formatDayLabel, startOfDay } from '@/lib/helpers';
import { getMealsInRange } from '@/lib/supabase';

type Metric = 'calories' | 'protein';
type Status = 'loading' | 'error' | 'ready';

// One day's totals
type DayTotal = {
  key: string;      // e.g. "2026-12-8", used to match meals to days
  date: Date;
  calories: number;
  protein: number;
  logged: boolean;  // true when at least one meal was saved that day
};

// The one colour used for the bars. Both were checked for contrast
// against the light (#f2f2f2) and dark (#010101) backgrounds.
const BAR_COLOR_LIGHT = '#257de0';
const BAR_COLOR_DARK = '#338ced';

const CHART_HEIGHT = 160;


// --------------------------------------------------
// A small two-or-more-choice switch (e.g. "7 days | 30 days")
// --------------------------------------------------

type SegmentedProps<T extends string | number> = {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
};

function Segmented<T extends string | number>({
  options,
  value,
  onChange,
}: SegmentedProps<T>) {

  const colors = useThemeColors();

  return (
    <View
      style={{
        flexDirection: 'row',
        borderWidth: 1,
        borderColor: '#888888',
        borderRadius: 8,
        overflow: 'hidden',
      }}
    >
      {options.map((option) => {

        const selected = option.value === value;

        return (
          <Pressable
            key={String(option.value)}
            onPress={() => onChange(option.value)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            style={{
              paddingVertical: 8,
              paddingHorizontal: 14,
              backgroundColor: selected ? colors.backgroundSelected : 'transparent',
            }}
          >
            <Text style={{ fontWeight: selected ? 'bold' : 'normal' }}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}


// --------------------------------------------------
// The bar chart (drawn with plain Views, no extra library)
// --------------------------------------------------

type BarChartProps = {
  data: DayTotal[];
  metric: Metric;
  goal: number | null;      // draws a dashed line when set
  unit: string;
  selectedKey: string | null;
  onSelect: (key: string | null) => void;
};

// Rounds a number UP to a tidy axis value (e.g. 2130 -> 2500)
function niceMax(value: number) {
  if (value <= 0) return 1;
  const magnitude = Math.pow(10, Math.floor(Math.log10(value)));
  const steps = [1, 2, 2.5, 5, 10];
  for (const step of steps) {
    if (value <= step * magnitude) return step * magnitude;
  }
  return 10 * magnitude;
}

function BarChart({ data, metric, goal, unit, selectedKey, onSelect }: BarChartProps) {

  const scheme = useColorScheme();
  const colors = useThemeColors();
  const barColor = scheme === 'dark' ? BAR_COLOR_DARK : BAR_COLOR_LIGHT;

  // The chart's width is only known once it has been drawn
  const [width, setWidth] = useState(0);

  const values = data.map((day) => (metric === 'calories' ? day.calories : day.protein));

  // The top of the chart: the biggest value or the goal, whichever is larger
  const yMax = niceMax(Math.max(goal ?? 0, ...values));

  // Each day gets an equal slot; the bar itself is thinner than its slot
  const slot = width > 0 ? width / data.length : 0;
  const barWidth = Math.max(4, Math.min(24, slot * 0.55));

  // The goal line is drawn as little dashes
  const dashCount = Math.floor(width / 10);

  const showEveryLabel = data.length <= 7;
  const labelFor = (date: Date) =>
    date.toLocaleDateString('en-GB', { weekday: 'short' });
  const shortDate = (date: Date) =>
    date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

  return (
    <View>

      <View
        style={{ height: CHART_HEIGHT }}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      >

        {/* The baseline (zero) */}
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: 1,
            backgroundColor: '#88888888',
          }}
        />

        {/* Top-of-chart value */}
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0 }}>
          <Text style={{ fontSize: 11, color: colors.textSecondary }}>
            {yMax} {unit}
          </Text>
        </View>

        {/* The bars: one pressable column per day, so the tap area is big */}
        <View style={{ flexDirection: 'row', height: CHART_HEIGHT }}>
          {data.map((day, index) => {

            const value = values[index];
            const barHeight = day.logged
              ? Math.max(2, (value / yMax) * CHART_HEIGHT)
              : 0;

            // Dim the other bars while one is selected
            const dimmed = selectedKey !== null && selectedKey !== day.key;

            return (
              <Pressable
                key={day.key}
                onPress={() => onSelect(selectedKey === day.key ? null : day.key)}
                accessibilityRole="button"
                accessibilityLabel={
                  day.logged
                    ? `${formatDayLabel(day.date)}: ${Math.round(value)} ${unit}`
                    : `${formatDayLabel(day.date)}: no meals logged`
                }
                style={{
                  width: slot,
                  height: CHART_HEIGHT,
                  justifyContent: 'flex-end',
                  alignItems: 'center',
                }}
              >
                <View
                  style={{
                    width: barWidth,
                    height: barHeight,
                    backgroundColor: barColor,
                    // Rounded top, flat bottom so the bar sits on the baseline
                    borderTopLeftRadius: 4,
                    borderTopRightRadius: 4,
                    opacity: dimmed ? 0.4 : 1,
                  }}
                />
              </Pressable>
            );
          })}
        </View>

        {/* The goal line (dashed), drawn over the bars */}
        {goal !== null && width > 0 && (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: (goal / yMax) * CHART_HEIGHT,
              flexDirection: 'row',
            }}
          >
            {Array.from({ length: dashCount }).map((_, i) => (
              <View
                key={i}
                style={{
                  width: 5,
                  height: 1.5,
                  marginRight: 5,
                  backgroundColor: colors.textSecondary,
                }}
              />
            ))}
          </View>
        )}

        {goal !== null && (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              right: 0,
              bottom: (goal / yMax) * CHART_HEIGHT + 3,
            }}
          >
            <Text style={{ fontSize: 11, color: colors.textSecondary }}>
              goal {goal}
            </Text>
          </View>
        )}

      </View>

      {/* Labels under the chart */}
      {showEveryLabel ? (
        <View style={{ flexDirection: 'row', marginTop: 6 }}>
          {data.map((day) => (
            <Text
              key={day.key}
              style={{
                width: slot,
                textAlign: 'center',
                fontSize: 11,
                color: colors.textSecondary,
              }}
            >
              {labelFor(day.date)}
            </Text>
          ))}
        </View>
      ) : (
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            marginTop: 6,
          }}
        >
          <Text style={{ fontSize: 11, color: colors.textSecondary }}>
            {shortDate(data[0].date)}
          </Text>
          <Text style={{ fontSize: 11, color: colors.textSecondary }}>
            {shortDate(data[Math.floor(data.length / 2)].date)}
          </Text>
          <Text style={{ fontSize: 11, color: colors.textSecondary }}>
            Today
          </Text>
        </View>
      )}

    </View>
  );
}


// --------------------------------------------------
// One number tile (e.g. "Average calories 1850 kcal")
// --------------------------------------------------

function StatTile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <View
      style={{
        flexBasis: '47%',
        flexGrow: 1,
        padding: 12,
        borderWidth: 1,
        borderColor: '#888888',
        borderRadius: 12,
      }}
    >
      <Text style={{ fontSize: 13 }}>{label}</Text>
      <Text style={{ fontSize: 22, fontWeight: 'bold', marginTop: 4 }}>{value}</Text>
      {note ? <Text style={{ fontSize: 12, marginTop: 2, opacity: 0.7 }}>{note}</Text> : null}
    </View>
  );
}


// --------------------------------------------------
// THE SCREEN
// --------------------------------------------------

export default function SummaryScreen() {

  const colors = useThemeColors();
  const { goals } = useGoals();

  const [days, setDays] = useState<7 | 30>(7);
  const [metric, setMetric] = useState<Metric>('calories');
  const [status, setStatus] = useState<Status>('loading');
  const [meals, setMeals] = useState<
    { calories: number | string; protein_g: number | string; eaten_at: string }[]
  >([]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [pulling, setPulling] = useState(false);

  // Remembers the latest request so a slow, old answer can be ignored
  const requestId = useRef(0);

  // Remembers the chosen period for the focus effect further down
  const daysRef = useRef(days);


  // Fetches the meals for the last `rangeDays` days (including today)
  async function load(rangeDays: number, showLoading: boolean) {

    const id = ++requestId.current;

    if (showLoading) setStatus('loading');

    // Start of the first day, and the start of tomorrow (the end is exclusive)
    const end = startOfDay(new Date());
    end.setDate(end.getDate() + 1);

    const start = startOfDay(new Date());
    start.setDate(start.getDate() - (rangeDays - 1));

    const result = await getMealsInRange(start, end);

    // A newer request has started: drop this answer
    if (id !== requestId.current) return;

    // null means the request FAILED (an empty list is a period with no meals)
    if (result === null) {
      setStatus('error');
      return;
    }

    setMeals(result);
    setStatus('ready');
  }

  // Load again whenever the period changes
  useEffect(() => {
    daysRef.current = days;
    setSelectedKey(null);
    load(days, true);
  }, [days]);

  // Reload when the user comes back to this tab (they may have added or
  // edited meals). The first focus is skipped: the effect above did it.
  const firstFocus = useRef(true);

  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      load(daysRef.current, false);
    }, [])
  );

  async function handlePullRefresh() {
    setPulling(true);
    try {
      await load(days, false);
    } finally {
      setPulling(false);
    }
  }


  // --------------------------------------------------
  // WORK OUT THE DAILY TOTALS
  // --------------------------------------------------

  // useMemo means "only redo this when meals or days change"
  const perDay = useMemo(() => {

    const today = startOfDay(new Date());
    const list: DayTotal[] = [];
    const byKey = new Map<string, DayTotal>();

    // One empty row for each day in the period, oldest first
    for (let back = days - 1; back >= 0; back--) {
      const date = new Date(today);
      date.setDate(today.getDate() - back);
      const row: DayTotal = {
        key: dayKey(date),
        date,
        calories: 0,
        protein: 0,
        logged: false,
      };
      list.push(row);
      byKey.set(row.key, row);
    }

    // Add each meal to the day it was eaten on (local time)
    for (const meal of meals) {
      const row = byKey.get(dayKey(new Date(meal.eaten_at)));
      if (row) {
        row.calories += Number(meal.calories);
        row.protein += Number(meal.protein_g);
        row.logged = true;
      }
    }

    return list;

  }, [meals, days]);


  // --------------------------------------------------
  // WORK OUT THE STATS
  // --------------------------------------------------

  // Only days with at least one meal count, otherwise a day you forgot
  // to log would drag the average down to zero.
  const loggedDays = perDay.filter((day) => day.logged);

  const average = (pick: (day: DayTotal) => number) =>
    loggedDays.length === 0
      ? null
      : Math.round(loggedDays.reduce((sum, day) => sum + pick(day), 0) / loggedDays.length);

  const avgCalories = average((day) => day.calories);
  const avgProtein = average((day) => day.protein);

  // The calorie goal is a LIMIT (stay at or under it);
  // the protein goal is a MINIMUM (reach it).
  const daysUnderCalorieGoal =
    goals.calorie_goal === null
      ? null
      : loggedDays.filter((day) => day.calories <= goals.calorie_goal!).length;

  const daysReachedProtein =
    goals.protein_goal_g === null
      ? null
      : loggedDays.filter((day) => day.protein >= goals.protein_goal_g!).length;

  const isCalories = metric === 'calories';
  const goalForChart = isCalories ? goals.calorie_goal : goals.protein_goal_g;
  const unit = isCalories ? 'kcal' : 'g';

  // The line of text under the chart
  const selectedDay = perDay.find((day) => day.key === selectedKey);
  let caption = 'Tap a bar to see that day.';
  if (selectedDay) {
    caption = selectedDay.logged
      ? `${formatDayLabel(selectedDay.date)}: ${Math.round(selectedDay.calories)} kcal, ` +
        `${Math.round(selectedDay.protein)} g protein`
      : `${formatDayLabel(selectedDay.date)}: no meals logged`;
  }


  return (
    <Screen refreshing={pulling} onRefresh={handlePullRefresh}>

      <Text style={{ fontSize: 24, fontWeight: 'bold', marginBottom: 12 }}>
        Summary
      </Text>

      {/* Period and measure switches */}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 8,
          marginBottom: 16,
        }}
      >
        <Segmented
          options={[
            { value: 7, label: '7 days' },
            { value: 30, label: '30 days' },
          ]}
          value={days}
          onChange={setDays}
        />
        <Segmented
          options={[
            { value: 'calories', label: 'Calories' },
            { value: 'protein', label: 'Protein' },
          ]}
          value={metric}
          onChange={(value) => setMetric(value as Metric)}
        />
      </View>

      {status === 'error' && (
        <View
          style={{
            padding: 12,
            borderWidth: 1,
            borderColor: '#d32f2f',
            borderRadius: 10,
            marginBottom: 12,
          }}
        >
          <Text style={{ fontWeight: 'bold' }}>Couldn't load your summary</Text>
          <Text style={{ marginTop: 4 }}>
            Check your internet connection and try again.
          </Text>
          <View style={{ alignItems: 'flex-start', marginTop: 4 }}>
            <Button title="Try again" onPress={() => load(days, true)} />
          </View>
        </View>
      )}

      {status === 'loading' && <Text>Loading your summary...</Text>}

      {status === 'ready' && (
        <View>

          {/* Stat tiles */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            <StatTile
              label="Average calories"
              value={avgCalories === null ? '—' : `${avgCalories} kcal`}
              note="per day with meals"
            />
            <StatTile
              label="Average protein"
              value={avgProtein === null ? '—' : `${avgProtein} g`}
              note="per day with meals"
            />
            <StatTile
              label="Days logged"
              value={`${loggedDays.length} of ${days}`}
            />
            {daysUnderCalorieGoal !== null && (
              <StatTile
                label="Within calorie goal"
                value={`${daysUnderCalorieGoal} of ${loggedDays.length}`}
                note={`at or under ${goals.calorie_goal} kcal`}
              />
            )}
            {daysReachedProtein !== null && (
              <StatTile
                label="Protein goal reached"
                value={`${daysReachedProtein} of ${loggedDays.length}`}
                note={`${goals.protein_goal_g} g or more`}
              />
            )}
          </View>

          {goals.calorie_goal === null && goals.protein_goal_g === null && (
            <Text style={{ fontSize: 12, marginTop: 8, color: colors.textSecondary }}>
              Set your daily goals in Settings to see days on goal and a goal line.
            </Text>
          )}

          {/* Chart */}
          <Text style={{ fontSize: 16, fontWeight: 'bold', marginTop: 24, marginBottom: 12 }}>
            {isCalories ? 'Calories' : 'Protein'} per day, last {days} days
          </Text>

          <BarChart
            data={perDay}
            metric={metric}
            goal={goalForChart}
            unit={unit}
            selectedKey={selectedKey}
            onSelect={setSelectedKey}
          />

          <Text style={{ marginTop: 12 }}>{caption}</Text>

        </View>
      )}

    </Screen>
  );
}
