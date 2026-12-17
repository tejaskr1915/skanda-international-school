import apiClient from '../apiClient';
import { getApiBaseUrl } from '../../config/api';

export const catalogueApi = {
  async getCatalogueStates() {
    return apiClient.get('/catalogue/states', { skipAuth: true });
  },

  async getCatalogueProgrammes(branchId?: string | null) {
    return apiClient.get('/catalogue/programmes', {
      skipAuth: true,
      params: branchId ? { branchId } : undefined
    });
  },

  async getCatalogueBoards(params: {
    programmeCode?: string;
    stateUtId?: string;
    branchId?: string | null;
  }) {
    return apiClient.get('/catalogue/boards', {
      skipAuth: true,
      params: {
        programmeCode: params.programmeCode,
        stateUtId: params.stateUtId,
        branchId: params.branchId || undefined
      }
    });
  },

  async getCatalogueCourses(params: {
    programmeCode: string;
    boardId?: string;
    branchId?: string | null;
  }) {
    return apiClient.get('/catalogue/courses', {
      skipAuth: true,
      params: {
        programmeCode: params.programmeCode,
        boardId: params.boardId,
        branchId: params.branchId || undefined
      }
    });
  },

  async getCatalogueStreamsSpecializations(params: {
    courseClassId?: string;
    programmeCode?: string;
    branchId?: string | null;
  }) {
    return apiClient.get('/catalogue/streams-specializations', {
      skipAuth: true,
      params: {
        courseClassId: params.courseClassId,
        programmeCode: params.programmeCode,
        branchId: params.branchId || undefined
      }
    });
  },

  async getCatalogueCurriculum(params: {
    programmeCode: string;
    boardId?: string;
    courseClassId?: string;
    streamId?: string;
    stateUtId?: string;
    branchId?: string | null;
  }) {
    return apiClient.get('/catalogue/curriculum', {
      skipAuth: true,
      params: {
        programmeCode: params.programmeCode,
        boardId: params.boardId,
        courseClassId: params.courseClassId,
        streamId: params.streamId,
        stateUtId: params.stateUtId,
        branchId: params.branchId || undefined
      }
    });
  },

  getCatalogueSyllabusPdfUrl(params: {
    programmeCode?: string;
    boardId?: string;
    courseClassId?: string;
    stateUtId?: string;
    branchId?: string | null;
  }) {
    const qs = new URLSearchParams();
    if (params.programmeCode) qs.append('programmeCode', params.programmeCode);
    if (params.boardId) qs.append('boardId', params.boardId);
    if (params.courseClassId) qs.append('courseClassId', params.courseClassId);
    if (params.stateUtId) qs.append('stateUtId', params.stateUtId);
    if (params.branchId) qs.append('branchId', params.branchId);
    return `${getApiBaseUrl()}/catalogue/syllabus-pdf?${qs.toString()}`;
  },

  async getCatalogueTextbooks(params: {
    programmeCode?: string;
    boardId?: string;
    courseClassId?: string;
    stateUtId?: string;
    branchId?: string | null;
  }) {
    return apiClient.get('/catalogue/textbooks', {
      skipAuth: true,
      params: {
        programmeCode: params.programmeCode,
        boardId: params.boardId,
        courseClassId: params.courseClassId,
        stateUtId: params.stateUtId,
        branchId: params.branchId || undefined
      }
    });
  },

  // Admin Configuration APIs
  async getAdminCatalogueOverview(branchId?: string | null) {
    return apiClient.get('/catalogue/admin/overview', {
      branchId: branchId || undefined
    });
  },

  async addCatalogueBoard(payload: {
    name: string;
    code?: string;
    category?: 'SCHOOL_BOARD' | 'UNIVERSITY' | 'AUTONOMOUS';
    stateUtId?: string;
    programmeId?: string;
  }) {
    return apiClient.post('/catalogue/admin/boards', payload);
  },

  async addCatalogueCourse(payload: {
    programmeId: string;
    name: string;
    levelType?: 'CLASS' | 'DEGREE';
  }) {
    return apiClient.post('/catalogue/admin/courses', payload);
  },

  async addCatalogueStream(payload: {
    programmeId: string;
    courseClassId?: string;
    name: string;
    kind?: 'STREAM' | 'COMBINATION' | 'SPECIALIZATION';
    parentStreamName?: string;
  }) {
    return apiClient.post('/catalogue/admin/streams', payload);
  },

  async addCatalogueSubject(payload: {
    name: string;
    category?: string;
    isLanguage?: boolean;
    programmeId?: string;
    courseClassId?: string;
    roleType?: 'CORE' | 'SECOND_LANGUAGE' | 'ADDITIONAL' | 'COMBINATION_POOL';
  }) {
    return apiClient.post('/catalogue/admin/subjects', payload);
  },

  async toggleBranchOffering(payload: {
    programmeId: string;
    boardId?: string | null;
    courseClassId?: string | null;
    streamSpecializationId?: string | null;
    isEnabled?: boolean;
    lateralEntryEnabled?: boolean;
    lateralEntryYearsJson?: string[];
    lateralEntryQualificationsJson?: string[];
    syllabusPdfUrl?: string | null;
    textbookListUrl?: string | null;
    textbookListJson?: any;
  }) {
    return apiClient.put('/catalogue/admin/offerings/toggle', payload);
  },

  async updateCurriculumMapping(payload: {
    programmeId: string;
    courseClassId?: string | null;
    boardId?: string | null;
    streamSpecializationId?: string | null;
    subjectId: string;
    roleType?: 'CORE' | 'SECOND_LANGUAGE' | 'ADDITIONAL' | 'COMBINATION_POOL';
    isEnabled?: boolean;
  }) {
    return apiClient.put('/catalogue/admin/curriculum-mapping', payload);
  }
};

export default catalogueApi;
