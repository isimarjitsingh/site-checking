import type { NavigatorScreenParams } from '@react-navigation/native';

export type DocumentSegment = 'receipts' | 'handovers' | 'checklists';

export type TabParamList = {
  Home: undefined;
  Attendance: undefined;
  DPR: undefined;
  Documents: { segment?: DocumentSegment } | undefined;
  Defects: undefined;
};

export type RootStackParamList = {
  Login: undefined;
  Tabs: NavigatorScreenParams<TabParamList> | undefined;
  DPRForm: { dprId?: string } | undefined;
  ReceiptForm: undefined;
  HandoverForm: undefined;
  ChecklistRun: { templateId: string };
  DefectForm: undefined;
  DefectDetail: { defectId: string };
  Profile: undefined;
  Notifications: undefined;
  Admin: undefined;
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
