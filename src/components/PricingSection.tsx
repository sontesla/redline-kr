import { useState } from 'react';
import { Check } from 'lucide-react';

const PLANS = [
  {
    id: 'free',
    name: '무료',
    price: '0원',
    period: '월 3건 무료',
    featured: false,
    features: [
      '외부 서버 전송 0바이트 로컬 PDF 비교',
      '통합 보기 / 나란히 보기 지원',
      '금액·날짜·독소조항 기본 탐지',
      'HTML 인쇄 리포트 저장',
    ],
    cta: '현재 무료 체험 중',
  },
  {
    id: 'pro',
    name: '프로',
    price: '19,000원',
    period: '/ 월 (부가세 별도)',
    featured: true,
    badge: '추천 플랜',
    features: [
      '무제한 계약서·견적서 로컬 비교',
      '고위험 독소조항 정밀 하이라이트',
      'CSV(엑셀) · Markdown 요약 내보내기',
      '프리랜서·법무 담당자 우선 지원',
    ],
    cta: '프로 데모 선택',
  },
  {
    id: 'team',
    name: '팀 라이선스',
    price: '49,000원',
    period: '/ 월 (최대 10인)',
    featured: false,
    features: [
      '팀 전용 커스텀 독소조항 키워드 세트',
      '사내 폐쇄망/오프라인 배포 패키지',
      '관리자용 보안 감사 체크리스트 제공',
      '전담 온보딩 지원',
    ],
    cta: '팀 데모 선택',
  },
];

export function PricingSection() {
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null);

  return (
    <section id="pricing" className="section-block" aria-label="요금제 안내">
      <h2 className="section-heading">요금제 안내 (UI 데모)</h2>
      <p className="section-sub">
        실제 결제는 진행되지 않으며, 현재 모든 핵심 기능을 브라우저에서 바로 체험할 수 있습니다.
      </p>

      <div className="pricing-grid">
        {PLANS.map((plan) => (
          <div
            key={plan.id}
            className={`price-card ${plan.featured ? 'featured' : ''}`}
          >
            {plan.badge && <span className="price-badge">{plan.badge}</span>}
            <h3 className="price-name">{plan.name}</h3>
            <div className="price-amount tabular-nums">
              {plan.price} <span className="price-period">{plan.period}</span>
            </div>
            <ul className="price-features">
              {plan.features.map((feat) => (
                <li key={feat}>
                  <Check size={15} color="#059669" style={{ flexShrink: 0 }} aria-hidden="true" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className={plan.featured ? 'btn-primary' : 'btn-secondary'}
              onClick={() => setSelectedPlan(plan.name)}
            >
              {selectedPlan === plan.name ? `${plan.name} 데모 선택됨` : plan.cta}
            </button>
          </div>
        ))}
      </div>

      {selectedPlan && (
        <p
          role="status"
          style={{
            marginTop: 12,
            fontSize: 13,
            color: '#047857',
            fontWeight: 600,
          }}
        >
          [{selectedPlan}] 플랜은 UI 데모입니다. 실제 과금이나 서버 전송은 발생하지 않습니다.
        </p>
      )}
    </section>
  );
}
