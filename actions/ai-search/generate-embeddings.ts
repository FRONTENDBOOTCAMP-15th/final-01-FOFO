// 상품 등록 시 상품 정보를 임베딩하여 extra.embeddings에 저장
'use server';

import { ApiResponse } from '@/types/common';
import { ProductDetail } from '@/types/product';
import OpenAI from 'openai';

const API_URL = process.env.NEXT_PUBLIC_API_URL;
const CLIENT_ID = process.env.NEXT_PUBLIC_CLIENT_ID;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

// OpenAI 클라이언트 초기화 -> apiKey로 인증
const openai = new OpenAI({
  apiKey: OPENAI_API_KEY,
});

// 카테고리 영어 → 한글 변환 맵
const categoryMap: Record<string, string> = {
  // 메인 카테고리
  food: '사료',
  treat: '간식',
  supplies: '용품',
  health: '건강',
  clothing: '의류',
  // 서브 카테고리 - 사료
  dry: '건식',
  wet: '습식',
  'freeze-dried': '건조',
  // 서브 카테고리 - 강아지 간식
  gum: '껌',
  jerky: '저키',
  'dried-meat': '육포',
  can: '캔',
  biscuit: '비스킷',
  // 서브 카테고리 - 고양이 간식
  pouch: '파우치',
  snack: '스낵',
  'whole-meat': '통살',
  catnip: '캣닢',
  // 서브 카테고리 - 용품
  hygiene: '위생',
  toilet: '배변용품',
  toy: '장난감',
  outdoor: '외출',
  mat: '방석',
  litter: '모래',
  tower: '캣타워',
  scratcher: '스크래쳐',
  // 서브 카테고리 - 건강
  supplement: '보조제',
  checkup: '건강검진',
  skin: '피부',
  ointment: '연고',
  // 서브 카테고리 - 의류
  accessory: '액세서리',
  sleeveless: '민소매',
  'all-in-one': '올인원',
  outer: '아우터',
};

// 텍스트를 임베딩하는 함수
async function getEmbedding(text: string): Promise<number[]> {
  const response = await openai.embeddings.create({
    model: 'text-embedding-3-small',
    input: text,
  });

  return response.data[0].embedding;
}

// 상품 정보로 임베딩용 텍스트 생성
function createEmbeddingText(product: ProductDetail): string {
  // 동물 종류 한글 변환
  const petKorean = product.extra.pet === 'dog' ? '강아지' : '고양이';

  // 카테고리 한글 변환
  const mainCategoryKorean =
    categoryMap[product.extra.mainCategory] || product.extra.mainCategory;
  const subCategoryKorean = product.extra.subCategory
    ? categoryMap[product.extra.subCategory] || product.extra.subCategory
    : '';

  // 구조화된 텍스트 생성
  const embeddingText =
    `제목: ${product.name} 카테고리: ${petKorean} ${mainCategoryKorean} ${subCategoryKorean} 설명: ${product.content} `.trim();
  // 최대 4000자로 제한
  return embeddingText.slice(0, 4000);
}

// 상품 등록 시 임베딩 되도록 하는 단일 상품 임베딩 함수
// accessToken: 상품을 등록한 판매자의 토큰 → 본인 상품만 조회·수정할 수 있음
export async function embedSingleProduct(
  productId: number,
  accessToken: string
) {
  if (!accessToken) {
    console.error('단일 상품 임베딩 실패: 로그인 토큰이 없습니다.');
    return;
  }

  const authHeaders = {
    'Client-Id': CLIENT_ID!,
    Authorization: `Bearer ${accessToken}`,
  };

  try {
    // 1. 판매자 상품 상세 조회 api
    // 본인 상품이 아니면 404 → OpenAI를 호출하기 전에 중단됨
    const detailRes = await fetch(`${API_URL}/seller/products/${productId}`, {
      headers: authHeaders,
    });
    const detailData: ApiResponse<ProductDetail> = await detailRes.json();
    if (!detailData.ok) {
      throw new Error(
        `상품 조회 실패: ${detailRes.status} ${detailData.message}`
      );
    }

    const productDetail: ProductDetail = detailData.item;

    // 2. 상품 임베딩용 텍스트 생성(카테고리 필터링)
    const embeddingText = createEmbeddingText(productDetail);

    // 3. 상품 임베딩 작업
    const embedding = await getEmbedding(embeddingText);

    const extra = productDetail.extra;
    extra.embeddings = embedding;
    const body = {
      extra,
    };

    // 4. 상품 수정 api (판매자 본인 토큰으로 extra.embeddings 저장)
    const editRes = await fetch(`${API_URL}/seller/products/${productId}`, {
      method: 'PATCH',
      headers: {
        ...authHeaders,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!editRes.ok) {
      const errText = await editRes.text();
      throw new Error(`수정 실패: ${editRes.status} ${errText}`);
    }
  } catch (error) {
    console.error('단일 상품 임베딩 실패:', error);
  }
}
