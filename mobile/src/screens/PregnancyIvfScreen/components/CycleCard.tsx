import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { PillBadge } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { useFields } from '../../../stores/useFields';
import { HEADER_DIVIDER, COLORS } from '../../../theme';
import { styles } from '../styles';
import { DateLine } from './DateLine';
import { cycleStageStep, cycleStatusText, doctorDisplayName, testResultText, timelineStepLabel } from '../utils';

/**
 * One IVF or IUI cycle: a short summary (status, current stage, result, doctor) and the timeline,
 * with everything else she logged behind "Show details" so the stage is easy to spot.
 */
export function CycleCard({
  lang,
  kind,
  cycle,
  heading,
  doctorExtra,
  details,
  onEdit,
  onDelete,
  onClose,
}: {
  lang: Language;
  kind: 'ivf' | 'iui';
  cycle: any;
  heading: string;
  /** Shown after the doctor on the same line (e.g. embryos frozen) */
  doctorExtra?: string;
  /** The detail lines, without bullets */
  details: string[];
  onEdit: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const { formatDate } = useDateTimePrefs();
  const [{ open }, { open: setOpen }] = useFields(() => ({ open: false }));
  const active = (cycle.status || 'active') === 'active';
  const timeline: any[] = cycle.timeline || [];
  const stage = cycleStageStep(timeline);
  const resultStep = timeline.find((s) => s.key === 'beta_hcg' || s.key === 'test');
  const result = resultStep?.detail ? testResultText(lang, resultStep.detail) : '';
  const positive = String(resultStep?.detail || '').toLowerCase() === 'positive';
  const doctor = doctorDisplayName(lang, cycle.doctorName);
  const doctorLine = [doctor, doctorExtra].filter(Boolean).join(' • ');

  return (
    <View style={styles.subPageItemCard}>
      <View style={[styles.rowBetween, HEADER_DIVIDER]}>
        <Text style={[styles.bold, { flex: 1 }]}>{heading}</Text>
        <PillBadge label={cycleStatusText(lang, cycle.status)} tone={active ? 'success' : 'teal'} />
      </View>

      {stage ? (
        <View style={{ marginTop: 8 }}>
          <DateLine
            label={`${t(lang, active && !stage.done ? 'cycleCurrentStage' : 'cycleLastStage')}: ${timelineStepLabel(lang, kind, stage.step, cycle)}`}
            sep={stage.step.date ? ' • ' : ''}
            date={stage.step.date ? formatDate(stage.step.date) : ''}
            textStyle={[styles.stageText, { marginTop: 0 }]}
          />
        </View>
      ) : null}
      {result ? (
        <Text style={[styles.muted, { color: positive ? COLORS.success : COLORS.ink }]}>
          {t(lang, 'cycleResult')}: {result}
        </Text>
      ) : null}
      {doctorLine ? <Text style={styles.muted}>{doctorLine}</Text> : null}

      <View style={{ marginTop: 8 }}>
        {timeline.map((step: any) => {
          const isStage = active && !stage?.done && stage?.step === step;
          return (
            <View key={step.key} style={styles.stepRow}>
              <View
                style={[
                  styles.stepDot,
                  step.status === 'completed' && { backgroundColor: COLORS.success },
                  isStage && styles.stepDotCurrent,
                ]}
              />
              <DateLine
                label={timelineStepLabel(lang, kind, step, cycle)}
                date={step.date ? formatDate(step.date) : t(lang, 'pendingLabel')}
                suffix={step.detail ? ` (${testResultText(lang, step.detail)})` : ''}
                textStyle={[styles.stepLabel, isStage && styles.stepLabelCurrent]}
              />
            </View>
          );
        })}
      </View>

      {details.length ? (
        <>
          <TouchableOpacity
            onPress={() => setOpen((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            style={styles.detailsToggle}
          >
            <Text style={styles.detailsToggleTxt}>
              {open ? t(lang, 'cycleHideDetails') : `${t(lang, 'cycleShowDetails')} (${details.length})`}
            </Text>
          </TouchableOpacity>
          {open
            ? details.map((line, i) => (
                <Text key={`d-${i}`} style={styles.muted}>
                  • {line}
                </Text>
              ))
            : null}
        </>
      ) : null}

      <View style={styles.actionRow}>
        <TouchableOpacity onPress={onEdit} accessibilityRole="button" style={styles.smallBtn}>
          <Text style={styles.smallBtnTxt}>{t(lang, 'edit')}</Text>
        </TouchableOpacity>
        {active ? (
          <TouchableOpacity onPress={onClose} accessibilityRole="button" style={styles.smallBtn}>
            <Text style={styles.smallBtnTxt}>{t(lang, 'closeCycleBtn')}</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity onPress={onDelete} accessibilityRole="button" style={[styles.smallBtn, styles.dangerBtn]}>
          <Text style={[styles.smallBtnTxt, styles.dangerBtnTxt]}>{t(lang, 'delete')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
