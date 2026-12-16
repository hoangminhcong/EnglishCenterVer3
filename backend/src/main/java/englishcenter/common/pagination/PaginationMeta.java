package englishcenter.common.pagination;

import org.springframework.data.domain.Page;

public record PaginationMeta(int page, int pageSize, long total, int totalPages) {

    public static PaginationMeta from(Page<?> result) {
        return new PaginationMeta(result.getNumber() + 1, result.getSize(),
                result.getTotalElements(), result.getTotalPages());
    }
}
