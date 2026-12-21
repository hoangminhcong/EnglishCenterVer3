package englishcenter.modules.promotions.service;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import englishcenter.common.exception.ApiException;
import englishcenter.modules.promotions.dto.PromotionDtos.*;
import englishcenter.modules.promotions.repository.PromotionRepository.Product;
import englishcenter.modules.promotions.repository.PromotionRepository.Rule;
import englishcenter.modules.promotions.service.PromotionPricing.Context;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.*;

class PromotionPricingTests {
    private static final OffsetDateTime START = OffsetDateTime.parse("2026-12-01T00:00:00+07:00");
    private static final Product COURSE = new Product(UUID.randomUUID(), 2_500_000, false);
    private static final Product COMBO = new Product(UUID.randomUUID(), 4_000_000, true);
    private static final UUID CAMPUS = UUID.randomUUID();
    private static final Context SINGLE = new Context(COURSE, CAMPUS, START.toLocalDate().plusDays(7), false, 1);

    private static Rule rule(Discount discount, String amount, int priority, Audience audience, boolean stackable) {
        var t = new Terms("Hè", null, "", Mode.AUTO, priority, discount, new BigDecimal(amount),
                discount==Discount.PERCENT ? 500_000L : null, discount==Discount.GIFT ? "Giáo trình" : null,
                0, audience, 2, 7, CAMPUS, Scope.ALL, stackable, START, START.plusDays(10),
                5, 1, Status.ACTIVE, List.of(), List.of(), 1);
        return new Rule(UUID.randomUUID(), t, 0, false);
    }

    @Test
    void percentageIsRoundedInDongAndCapped() {
        var t = rule(Discount.PERCENT,"25",1,Audience.ALL,false).terms();
        assertThat(PromotionPricing.discount(t, 10_002)).isEqualTo(2501);
        assertThat(PromotionPricing.discount(t, COURSE.price())).isEqualTo(500_000);
    }

    @Test
    void showsActualSavingsWhenPercentHitsTheCap() {
        var capped = rule(Discount.PERCENT,"25",1,Audience.ALL,false);
        var standard = rule(Discount.PERCENT,"15",1,Audience.ALL,false);
        assertThat(PromotionPricing.choose(List.of(capped),SINGLE,START,r -> true).badge()).isEqualTo("Giảm 500k");
        assertThat(PromotionPricing.choose(List.of(standard),SINGLE,START,r -> true).badge()).isEqualTo("−15%");
    }

    @Test
    void fixedDiscountNeverExceedsOriginalAndGiftsDoNotReduceTuition() {
        var fixed = rule(Discount.FIXED_AMOUNT,"50000",1,Audience.ALL,false);
        assertThat(PromotionPricing.discount(fixed.terms(), 10_000)).isEqualTo(10_000);
        var gift = rule(Discount.GIFT,"0",1,Audience.ALL,false);
        var q = PromotionPricing.choose(List.of(gift), SINGLE, START, r -> true);
        assertThat(q.finalPrice()).isEqualTo(COURSE.price());
        assertThat(q.giftNote()).isEqualTo("Giáo trình");
    }

    @Test
    void exactlyOneRuleWinsByPriorityThenSavingsAndIndividualLimit() {
        var high = rule(Discount.PERCENT,"10",4,Audience.ALL,false);
        var higher = rule(Discount.PERCENT,"12",4,Audience.ALL,false);
        var low = rule(Discount.PERCENT,"20",2,Audience.ALL,false);
        var rules = List.of(high, low, higher);
        var q = PromotionPricing.choose(rules, SINGLE, START, r -> true);
        assertThat(q.promotionId()).isEqualTo(higher.id());
        assertThat(q.finalPrice()).isEqualTo(2_200_000);
        assertThat(PromotionPricing.choose(rules,SINGLE,START,r -> r!=higher).promotionId()).isEqualTo(high.id());
        assertThat(PromotionPricing.choose(rules,SINGLE,START,r -> false).finalPrice()).isEqualTo(COURSE.price());
    }

    @Test
    void checksCampusGroupReturningAndEarlyCutoffWithoutAdvertisingPersonalConditions() {
        var early = rule(Discount.PERCENT,"10",1,Audience.EARLY_BIRD,false).terms();
        var group = rule(Discount.PERCENT,"10",1,Audience.GROUP,false).terms();
        var novice = rule(Discount.PERCENT,"10",1,Audience.NEW,false).terms();
        var returning = rule(Discount.PERCENT,"10",1,Audience.RETURNING,false).terms();
        var today = START.toLocalDate();
        var two = new Context(COURSE, CAMPUS, null, true, 2);
        assertThat(PromotionPricing.applies(early,SINGLE,today)).isTrue();
        assertThat(PromotionPricing.applies(early,SINGLE,today.plusDays(1))).isFalse();
        assertThat(PromotionPricing.applies(group,SINGLE,today)).isFalse();
        assertThat(PromotionPricing.applies(group,two,today)).isTrue();
        assertThat(PromotionPricing.applies(novice,SINGLE,today)).isTrue();
        assertThat(PromotionPricing.applies(novice,new Context(COURSE,CAMPUS,null,null,1),today)).isFalse();
        assertThat(PromotionPricing.applies(returning,two,today)).isTrue();
        assertThat(PromotionPricing.applies(returning,new Context(COURSE,null,null,true,1),today)).isFalse();
    }

    @Test
    void comboRequiresOptInAndClockUsesExclusiveEnd() {
        var eligible = rule(Discount.PERCENT,"10",1,Audience.ALL,true);
        var blocked = rule(Discount.PERCENT,"10",1,Audience.ALL,false);
        var combo = new Context(COMBO,CAMPUS,null,false,1);
        assertThat(PromotionPricing.applies(blocked.terms(),combo,START.toLocalDate())).isFalse();
        assertThat(PromotionPricing.applies(eligible.terms(),combo,START.toLocalDate())).isTrue();
        assertThat(PromotionPricing.state(eligible,START.minusSeconds(1))).isEqualTo(State.UPCOMING);
        assertThat(PromotionPricing.state(eligible,START)).isEqualTo(State.RUNNING);
        assertThat(PromotionPricing.state(eligible,START.plusDays(10))).isEqualTo(State.EXPIRED);
        assertThat(PromotionPricing.state(new Rule(eligible.id(),eligible.terms(),5,true),START)).isEqualTo(State.EXHAUSTED);
    }

    @Test
    void groupRequiresExplicitSelectionAndEnoughPeople() {
        var group = rule(Discount.PERCENT,"10",10,Audience.GROUP,false);
        var ordinary = rule(Discount.PERCENT,"20",20,Audience.ALL,false);
        assertThat(PromotionPricing.matchesSelection(group,null,null)).isFalse();
        assertThat(PromotionPricing.matchesSelection(group,group.id(),null)).isTrue();
        assertThat(PromotionPricing.matchesSelection(ordinary,group.id(),null)).isFalse();
        assertThat(PromotionPricing.matchesSelection(group,group.id(),"OTHER")).isFalse();
        assertThat(PromotionPricing.choose(List.of(group),SINGLE,START,r -> true).promotionId()).isNull();
        var pair = new Context(COURSE,CAMPUS,null,false,2);
        assertThat(PromotionPricing.choose(List.of(group),pair,START,r -> true).promotionId()).isEqualTo(group.id());
    }

    @Test
    void explicitChoiceCanOverrideHigherPriorityWithoutStacking() {
        var high = rule(Discount.PERCENT,"10",100,Audience.ALL,false);
        var selected = rule(Discount.FIXED_AMOUNT,"450000",1,Audience.ALL,false);
        var rules = List.of(high,selected);
        var q = PromotionPricing.choose(rules,SINGLE,START,
                r -> PromotionPricing.matchesSelection(r,selected.id(),null));
        assertThat(q.promotionId()).isEqualTo(selected.id());
        assertThat(q.finalPrice()).isEqualTo(2_050_000);
        assertThat(PromotionPricing.matchesSelection(high,null,null)).isTrue();
    }

    @Test
    void rejectsInvalidAmounts() {
        assertThatThrownBy(() -> PromotionService.validate(rule(Discount.PERCENT,"101",1,Audience.ALL,false).terms()))
                .isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> PromotionService.validate(rule(Discount.FIXED_AMOUNT,"0.5",1,Audience.ALL,false).terms()))
                .isInstanceOf(ApiException.class);
    }
}
