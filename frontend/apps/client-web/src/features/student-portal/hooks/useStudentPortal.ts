import { ApiClientError } from '@english-center/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CLIENT_QUERY_KEYS } from '@/services/api/queryKeys';
import { useAuth } from '@/features/auth/hooks/useAuth';
import {
  sendCourseRequest,
  studentPortalRepository,
} from '../repositories/studentPortal.repository';
import type {
  CourseRequest,
  CreateSupportRequestInput,
  SubmitDemoScoreInput,
  SubmitHomeworkInput,
} from '../model/studentPortal.types';

export const studentPortalQueryKeys = CLIENT_QUERY_KEYS.studentPortal;

export function useStudentCourseAccess(enabled = true) {
  const { user } = useAuth();
  const portal = useStudentPortalData(enabled);
  return {
    user,
    checking: Boolean(user && enabled && portal.isPending),
    hasEnrollment: Boolean(user && portal.isSuccess && portal.data.hasEnrollment &&
      portal.data.student.id === user.id),
    canRequestConsultation: !user || (portal.isSuccess && portal.data.student.id === user.id &&
      !portal.data.studying),
    error: portal.isError && !(portal.error instanceof ApiClientError && portal.error.status === 403),
    retry: portal.refetch,
  };
}

export function useStudentPortalData(enabled = true) {
  const { user } = useAuth();
  const studentId = user?.id ?? 'guest';

  return useQuery({
    queryKey: studentPortalQueryKeys.dataset(studentId),
    staleTime: 0,
    refetchOnWindowFocus: true,
    queryFn: () => studentPortalRepository.getPortalDataset(studentId),
    enabled: enabled && Boolean(user?.id),
  });
}

export function useStudentTuitionOverview() {
  const { user } = useAuth();
  const studentId = user?.id ?? 'guest';

  return useQuery({
    queryKey: studentPortalQueryKeys.tuition(studentId),
    queryFn: () => studentPortalRepository.getTuitionOverview(studentId),
    enabled: Boolean(user?.id),
  });
}

export function useSubmitHomeworkMutation() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const studentId = user?.id ?? 'guest';

  return useMutation({
    mutationFn: (input: SubmitHomeworkInput) =>
      studentPortalRepository.submitHomework(studentId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: studentPortalQueryKeys.dataset(studentId),
      });
    },
  });
}

export function useSubmitDemoScoreMutation() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const studentId = user?.id ?? 'guest';

  return useMutation({
    mutationFn: (input: SubmitDemoScoreInput) =>
      studentPortalRepository.submitDemoScore(studentId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: studentPortalQueryKeys.dataset(studentId),
      });
    },
  });
}

export function useCreateSupportRequestMutation() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const studentId = user?.id ?? 'guest';

  return useMutation({
    mutationFn: (input: CreateSupportRequestInput) =>
      studentPortalRepository.createSupportRequest(studentId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: studentPortalQueryKeys.dataset(studentId),
      });
    },
  });
}

export function useSendCourseRequestMutation() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const studentId = user?.id ?? 'guest';

  return useMutation({
    mutationFn: (input: CourseRequest) => sendCourseRequest(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: studentPortalQueryKeys.dataset(studentId),
      });
    },
  });
}
