/**
 * Toạ độ trung tâm các tỉnh/thành (theo slug bảng Province) để đặt khung nhìn bản đồ đường phố.
 * `hubs` = các khu tập trung văn phòng trong đô thị lớn - chỉ dùng để rải dữ liệu minh hoạ cho giống thực tế.
 * Toạ độ là trung tâm đô thị chính, làm tròn 3 chữ số - đủ cho khung nhìn, không dùng làm địa chỉ.
 * Tỉnh admin thêm mới chưa có ở đây thì bản đồ khu vực không chọn được, vẫn xem được ở bản đồ cả nước.
 */
export type LatLng = [lat: number, lng: number];

export type ProvinceGeo = { center: LatLng; zoom: number; hubs?: Array<{ at: LatLng; weight: number }> };

export const PROVINCE_GEO: Record<string, ProvinceGeo> = {
  "ha-noi": {
    center: [21.022, 105.83],
    zoom: 12,
    hubs: [
      { at: [21.029, 105.852], weight: 5 }, // Hoàn Kiếm
      { at: [21.034, 105.816], weight: 4 }, // Ba Đình
      { at: [21.017, 105.829], weight: 5 }, // Đống Đa
      { at: [21.033, 105.79], weight: 6 }, // Cầu Giấy
      { at: [20.996, 105.809], weight: 4 }, // Thanh Xuân
      { at: [21.008, 105.857], weight: 3 }, // Hai Bà Trưng
      { at: [21.018, 105.766], weight: 4 }, // Nam Từ Liêm
      { at: [20.972, 105.778], weight: 3 }, // Hà Đông
      { at: [21.046, 105.89], weight: 2 }, // Long Biên
      { at: [20.976, 105.848], weight: 2 }, // Hoàng Mai
    ],
  },
  "ho-chi-minh": {
    center: [10.79, 106.695],
    zoom: 12,
    hubs: [
      { at: [10.776, 106.7], weight: 6 }, // Quận 1
      { at: [10.784, 106.686], weight: 5 }, // Quận 3
      { at: [10.804, 106.708], weight: 4 }, // Bình Thạnh
      { at: [10.799, 106.68], weight: 3 }, // Phú Nhuận
      { at: [10.801, 106.652], weight: 4 }, // Tân Bình
      { at: [10.734, 106.722], weight: 3 }, // Quận 7
      { at: [10.849, 106.754], weight: 3 }, // Thủ Đức
      { at: [10.774, 106.667], weight: 3 }, // Quận 10
      { at: [10.838, 106.665], weight: 2 }, // Gò Vấp
    ],
  },
  "da-nang": {
    center: [16.055, 108.21],
    zoom: 13,
    hubs: [
      { at: [16.06, 108.22], weight: 5 }, // Hải Châu
      { at: [16.07, 108.238], weight: 3 }, // Sơn Trà
      { at: [16.065, 108.19], weight: 3 }, // Thanh Khê
      { at: [16.022, 108.247], weight: 2 }, // Ngũ Hành Sơn
      { at: [16.074, 108.152], weight: 2 }, // Liên Chiểu
    ],
  },
  "hai-phong": { center: [20.845, 106.688], zoom: 13 },
  hue: { center: [16.464, 107.591], zoom: 13 },
  "can-tho": { center: [10.035, 105.77], zoom: 13 },
  "tuyen-quang": { center: [21.824, 105.214], zoom: 13 },
  "cao-bang": { center: [22.666, 106.258], zoom: 13 },
  "lai-chau": { center: [22.396, 103.458], zoom: 13 },
  "lao-cai": { center: [22.486, 103.971], zoom: 13 },
  "thai-nguyen": { center: [21.594, 105.848], zoom: 13 },
  "dien-bien": { center: [21.386, 103.017], zoom: 13 },
  "lang-son": { center: [21.854, 106.762], zoom: 13 },
  "son-la": { center: [21.326, 103.919], zoom: 13 },
  "phu-tho": { center: [21.323, 105.402], zoom: 13 },
  "bac-ninh": { center: [21.186, 106.076], zoom: 13 },
  "quang-ninh": { center: [20.96, 107.045], zoom: 13 },
  "hung-yen": { center: [20.646, 106.051], zoom: 13 },
  "ninh-binh": { center: [20.251, 105.975], zoom: 13 },
  "thanh-hoa": { center: [19.807, 105.785], zoom: 13 },
  "nghe-an": { center: [18.68, 105.681], zoom: 13 },
  "ha-tinh": { center: [18.356, 105.888], zoom: 13 },
  "quang-tri": { center: [17.469, 106.622], zoom: 13 },
  "quang-ngai": { center: [15.121, 108.804], zoom: 13 },
  "gia-lai": { center: [13.783, 109.22], zoom: 13 },
  "khanh-hoa": { center: [12.245, 109.19], zoom: 13 },
  "lam-dong": { center: [11.94, 108.458], zoom: 13 },
  "dak-lak": { center: [12.667, 108.05], zoom: 13 },
  "dong-nai": { center: [10.957, 106.843], zoom: 13 },
  "tay-ninh": { center: [10.536, 106.414], zoom: 13 },
  "vinh-long": { center: [10.254, 105.972], zoom: 13 },
  "dong-thap": { center: [10.36, 106.36], zoom: 13 },
  "ca-mau": { center: [9.177, 105.152], zoom: 13 },
  "an-giang": { center: [10.012, 105.081], zoom: 13 },
};

export function hasProvinceGeo(slug: string): boolean {
  return Object.hasOwn(PROVINCE_GEO, slug);
}
