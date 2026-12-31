/** Props of CoverageMeter: percentages, null for what the reports or the gate do not have. */
export interface CoverageMeterProps {
  coverage: number;
  line: number | null;
  branch: number | null;
  /** The coverage the quality gate asks for. */
  target: number | null;
}
