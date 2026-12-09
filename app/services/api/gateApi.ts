import apiClient from '../apiClient';

export const getGateVisitors = async (params?: { status?: string; date?: string; search?: string }) => {
  return apiClient.get('/admin/gate/visitors', { params });
};

export const createGateVisitor = async (payload: {
  visitorName: string;
  phone: string;
  purpose: string;
  personToMeet: string;
  idProofType?: string;
  idProofNumber?: string;
  vehicleNumber?: string;
  otpVerified?: boolean;
  notes?: string;
}) => {
  return apiClient.post('/admin/gate/visitors', payload);
};

export const updateGateVisitor = async (id: string, payload: any) => {
  return apiClient.put(`/admin/gate/visitors/${id}`, payload);
};

export const checkoutGateVisitor = async (id: string) => {
  return apiClient.patch(`/admin/gate/visitors/${id}/checkout`, {});
};

export const sendVisitorOtp = async (phone: string) => {
  return apiClient.post('/admin/gate/visitors/send-otp', { phone });
};

export const verifyVisitorOtp = async (phone: string, otp: string) => {
  return apiClient.post('/admin/gate/visitors/verify-otp', { phone, otp });
};

export const getGatePickups = async () => {
  return apiClient.get('/admin/gate/pickups');
};

export const createGatePickup = async (payload: {
  studentId: string;
  pickupPersonName: string;
  pickupPersonPhone: string;
  relation: string;
  reason: string;
  sendWhatsappConsent?: boolean;
}) => {
  return apiClient.post('/admin/gate/pickups', payload);
};

export const updateGatePickupStatus = async (
  id: string,
  payload: { status: 'APPROVED' | 'REJECTED' | 'EXITED'; rejectionReason?: string }
) => {
  return apiClient.patch(`/admin/gate/pickups/${id}/status`, payload);
};

export const gateApi = {
  getGateVisitors,
  createGateVisitor,
  updateGateVisitor,
  checkoutGateVisitor,
  sendVisitorOtp,
  verifyVisitorOtp,
  getGatePickups,
  createGatePickup,
  updateGatePickupStatus
};

export default gateApi;
